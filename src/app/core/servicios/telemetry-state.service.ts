import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { finalize, timeout } from 'rxjs/operators';
import { ObtenerSensoresUseCase } from '../casos-uso/obtener-sensores.usecase';
import { SensorData } from '../../domains/sensores/modelos/sensor.model';
import {
  DiagnosticoIA,
  EstadoRed,
  SaludRed,
  TelemetriaLog,
} from '../../domains/telemetria/modelos/telemetria.model';
import { INITIAL_SENSORS, procesarSensores } from '../estado/telemetria.store';
import { MUESTRAS_TABLA, SERIE_MAX_PUNTOS, anexarFIFO, fusionarHistorial } from '../estado/serie-historica';
import {
  HistorialApiRow,
  LatestApiResponse,
  mapDiagnostico,
  mapHistorialApi,
  mapLatestToPaquete,
  paqueteToLog,
  parseHoraApi,
} from '../estado/telemetria.mapper';
import { calcularEficiencias } from '../estado/eficiencia';
import { calcularPronosticoOperativo } from '../estado/pronostico-operativo';
import {
  PronosticoHistorico,
  calcularPronosticoHistoricoLocal,
} from '../estado/pronostico-historico';
import { DetalleCalculoIA, EscenarioSimulacion, MotorSimuladorIA } from '../estado/simulador-ia';

/** Cadencia real de los nodos ESP32 (un paquete cada ~5 s). */
export const INTERVALO_CONSULTA_DEFECTO_MS = 5_000;
const TIMEOUT_CONSULTA_MS = 8_000;
const TIMEOUT_HISTORIAL_MS = 20_000;
const FALLOS_PARA_OFFLINE = 3;
const SEGUNDOS_SIN_DATOS_DEGRADADO = 30;
const LATENCIA_DEGRADADA_MS = 1_500;
const MAX_DELTA_VOLUMEN_MS = 60_000;
const FILAS_RECIENTES = 100;

@Injectable({ providedIn: 'root' })
export class TelemetryStateService {
  private readonly sensoresUseCase = inject(ObtenerSensoresUseCase);
  private readonly http = inject(HttpClient);
  private readonly motorSimulador = new MotorSimuladorIA();

  private pollTimer?: ReturnType<typeof setTimeout>;
  private forecastTimer?: ReturnType<typeof setInterval>;
  private activo = false;
  private ultimoTimestampMs = 0;

  // --- Modo Simulación y Laboratorio IA ----------------------------------------
  readonly modoSimulacion = signal<boolean>(true);
  readonly escenarioSimulado = signal<EscenarioSimulacion>('normal');
  readonly detalleIA = signal<DetalleCalculoIA | null>(null);

  // --- Estado de la plataforma -------------------------------------------------
  readonly conectado = signal(false);
  readonly intervaloMs = signal(INTERVALO_CONSULTA_DEFECTO_MS);
  readonly totalMuestras = signal(0);
  readonly volumenTotalLitros = signal(0);
  readonly sensores = signal<SensorData[]>(INITIAL_SENSORS);
  readonly aiDiagnostic = signal<DiagnosticoIA | null>(null);

  /** Serie cronológica (antigua → reciente) con búfer FIFO de 24 h. Alimenta gráficas y reportes. */
  readonly serieHistorica = signal<TelemetriaLog[]>([]);
  /** Últimas 100 muestras, de más reciente a más antigua (compatibilidad con HU-34). */
  readonly logsRecientes = computed(() => this.serieHistorica().slice(-FILAS_RECIENTES).reverse());
  /** Muestras que alimentan la bitácora filtrable. */
  readonly logsTabla = computed(() => this.serieHistorica().slice(-MUESTRAS_TABLA).reverse());

  // --- Salud de red -----------------------------------------------------------
  readonly latenciaMs = signal<number | null>(null);
  private readonly fallos = signal(0);
  private readonly ultimoPaqueteEn = signal<number | null>(null);
  private readonly ahora = signal(Date.now());

  readonly saludRed = computed<SaludRed>(() => {
    const ultimo = this.ultimoPaqueteEn();
    const segundosSinDatos = ultimo === null ? null : Math.round((this.ahora() - ultimo) / 1000);
    const latenciaMs = this.latenciaMs();
    return { estado: this.resolverEstadoRed(segundosSinDatos, latenciaMs), latenciaMs, segundosSinDatos };
  });

  // --- Fases y eficiencia -----------------------------------------------------
  readonly sensoresFase1 = computed(() =>
    this.sensores().filter((s) => ['temperatura', 'humedad', 'agua', 'suelo'].includes(s.id)),
  );
  readonly sensoresFase2 = computed(() =>
    this.sensores().filter((s) => ['tds', 'caudal', 'ph', 'turbidez'].includes(s.id)),
  );
  readonly sensoresFase3 = computed(() =>
    this.sensores().filter((s) => ['presion', 'aire', 'sedimento', 'temp_liquido'].includes(s.id)),
  );
  readonly eficienciaFiltrado = computed(() => {
    this.totalMuestras();
    return calcularEficiencias(this.serieHistorica(), Date.now());
  });
  readonly pronosticoOperativo = computed(() =>
    calcularPronosticoOperativo(this.serieHistorica(), this.aiDiagnostic()),
  );
  private readonly forecastServidor = signal<PronosticoHistorico | null>(null);
  readonly pronosticoHistorico = computed<PronosticoHistorico>(
    () => this.forecastServidor() ?? calcularPronosticoHistoricoLocal(this.serieHistorica()),
  );

  // --- Configuración persistida -----------------------------------------------
  readonly ipEsp1 = signal(this.getInitialIp(1, '192.168.1.75'));
  readonly ipEsp2 = signal(this.getInitialIp(2, '192.168.100.98'));
  readonly ipEsp3 = signal(this.getInitialIp(3, '192.168.100.99'));
  readonly apiUrl = signal(this.getApiUrl());

  // --- Ciclo de vida ----------------------------------------------------------
  iniciar(intervalo: number = INTERVALO_CONSULTA_DEFECTO_MS): void {
    this.detener();
    this.activo = true;
    this.intervaloMs.set(intervalo);
    this.sembrarHistorialSimuladoSiVacio();
    if (!this.modoSimulacion()) {
      this.cargarHistorial();
    }
    this.cargarPronosticoHistorico();
    this.forecastTimer = setInterval(() => this.cargarPronosticoHistorico(), 5 * 60_000);
    this.consultar();
  }

  cambiarIntervalo(intervalo: number): void {
    this.intervaloMs.set(intervalo);
    if (!this.activo) return;
    clearTimeout(this.pollTimer);
    this.pollTimer = setTimeout(() => this.consultar(), intervalo);
  }

  detener(): void {
    this.activo = false;
    clearTimeout(this.pollTimer);
    if (this.forecastTimer) {
      clearInterval(this.forecastTimer);
      this.forecastTimer = undefined;
    }
  }

  // --- Control interactivo del Simulador e IA ----------------------------------
  toggleModoSimulacion(activar?: boolean): void {
    const nuevo = activar ?? !this.modoSimulacion();
    this.modoSimulacion.set(nuevo);
    if (nuevo) {
      this.sembrarHistorialSimuladoSiVacio();
      this.ejecutarPasoSimulado();
    } else {
      this.cargarHistorial();
      this.consultar();
    }
  }

  setEscenarioSimulacion(escenario: EscenarioSimulacion): void {
    this.escenarioSimulado.set(escenario);
    if (!this.modoSimulacion()) {
      this.modoSimulacion.set(true);
    }
    this.ejecutarPasoSimulado();
  }

  inyectarMuestraManual(): void {
    this.ejecutarPasoSimulado();
  }

  private sembrarHistorialSimuladoSiVacio(): void {
    if (this.serieHistorica().length > 10) return;
    const { logs, volumenFinal } = this.motorSimulador.generarHistorialInicial(Date.now());
    this.serieHistorica.set(logs);
    this.volumenTotalLitros.set(volumenFinal);
    this.totalMuestras.set(logs.length);

    // Poblar mini-historiales (sparklines) de las 12 tarjetas con las últimas 25 muestras
    const ultimos25 = logs.slice(-25);
    let lista = INITIAL_SENSORS;
    for (const l of ultimos25) {
      lista = procesarSensores(
        lista,
        {
          timestamp: l.hora,
          temperatura: l.temperatura,
          humedad: l.humedad,
          ph: l.ph,
          suelo: l.suelo,
          presion: l.presion,
          aire: l.aire,
          tds: l.tds,
          turbidez: l.turbidez,
          sedimento: l.sedimento,
          temp_liquido: l.temp_liquido,
          aguaAnalogico: l.aguaAnalogico,
          caudalLMin: l.caudal,
          volumenLitros: l.volumenLitros,
        },
        l.anomalousSensors ?? [],
      );
    }
    this.sensores.set(lista);
    if (logs.length > 0) {
      this.ultimoTimestampMs = logs[logs.length - 1].hora.getTime();
    }
  }

  private ejecutarPasoSimulado(): void {
    const ahora = new Date();
    const { paquete, detalle } = this.motorSimulador.generarMuestra(this.escenarioSimulado(), ahora);
    this.detalleIA.set(detalle);
    const latenciaSimulada = Math.round(14 + Math.random() * 12);
    this.alRecibir(paquete, latenciaSimulada);
  }

  // --- Carga inicial desde API -------------------------------------------------
  cargarPronosticoHistorico(): void {
    const url = `${this.apiUrl()}/api/telemetry/forecast`;
    this.http
      .get<PronosticoHistorico>(url)
      .pipe(timeout(TIMEOUT_HISTORIAL_MS))
      .subscribe({
        next: (data) => {
          if (data && Array.isArray(data.pronostico_dias) && data.pronostico_dias.length > 0) {
            this.forecastServidor.set({ ...data, fuente: 'servidor' });
          }
        },
        error: () => undefined,
      });
  }

  private cargarHistorial(): void {
    const url = `${this.apiUrl()}/api/telemetry/history?limit=${SERIE_MAX_PUNTOS}&horas=24&paso_seg=5`;
    this.http
      .get<HistorialApiRow[]>(url)
      .pipe(timeout(TIMEOUT_HISTORIAL_MS))
      .subscribe({
        next: (rows) => {
          if (!rows || rows.length === 0) return;
          const historial = mapHistorialApi(rows);
          this.serieHistorica.update((vivo) => fusionarHistorial(historial, vivo));
          this.totalMuestras.set(this.serieHistorica().length);
        },
        error: () => undefined,
      });
  }

  // --- Consulta periódica -----------------------------------------------------
  private consultar(): void {
    if (!this.activo) return;

    if (this.modoSimulacion()) {
      this.ejecutarPasoSimulado();
      this.programarSiguiente();
      return;
    }

    const inicio = performance.now();
    this.http
      .get<LatestApiResponse>(`${this.apiUrl()}/api/telemetry/latest`)
      .pipe(
        timeout(TIMEOUT_CONSULTA_MS),
        finalize(() => this.programarSiguiente()),
      )
      .subscribe({
        next: (res) => this.alRecibir(res, performance.now() - inicio),
        error: () => this.alFallar(),
      });
  }

  private programarSiguiente(): void {
    if (!this.activo) return;
    clearTimeout(this.pollTimer);
    this.pollTimer = setTimeout(() => this.consultar(), this.intervaloMs());
  }

  private alRecibir(res: LatestApiResponse, latenciaMs: number): void {
    this.fallos.set(0);
    this.conectado.set(true);
    this.latenciaMs.set(Math.round(latenciaMs));
    this.ahora.set(Date.now());
    if (!res?.timestamp) return;

    const diag = mapDiagnostico(res);
    this.aiDiagnostic.set(diag);
    const hora = parseHoraApi(res.timestamp);
    if (hora.getTime() === this.ultimoTimestampMs) return;
    this.incorporarPaquete(res, hora, diag);
  }

  private alFallar(): void {
    this.ahora.set(Date.now());
    this.fallos.update((n) => n + 1);
    if (this.fallos() >= FALLOS_PARA_OFFLINE) this.conectado.set(false);
  }

  private incorporarPaquete(res: LatestApiResponse, hora: Date, diag: DiagnosticoIA): void {
    const deltaMs = this.ultimoTimestampMs ? hora.getTime() - this.ultimoTimestampMs : 5000;
    const dtMin = Math.min(Math.max(deltaMs, 1000), MAX_DELTA_VOLUMEN_MS) / 60_000;
    const volumen = +(this.volumenTotalLitros() + (res.caudal ?? 0) * dtMin).toFixed(3);
    const pkg = mapLatestToPaquete(res, hora, volumen);

    this.ultimoTimestampMs = hora.getTime();
    this.ultimoPaqueteEn.set(Date.now());
    this.volumenTotalLitros.set(volumen);
    this.totalMuestras.update((n) => n + 1);
    this.sensores.update((lista) => procesarSensores(lista, pkg, diag.anomalous_sensors));
    this.serieHistorica.update((serie) => anexarFIFO(serie, paqueteToLog(pkg, diag)));
  }

  private resolverEstadoRed(segundosSinDatos: number | null, latenciaMs: number | null): EstadoRed {
    if (this.fallos() >= FALLOS_PARA_OFFLINE) return 'offline';
    if (latenciaMs === null) return 'conectando';
    const sinDatos = (segundosSinDatos ?? 0) > SEGUNDOS_SIN_DATOS_DEGRADADO;
    return sinDatos || latenciaMs > LATENCIA_DEGRADADA_MS ? 'degradado' : 'online';
  }

  // --- Acciones del supervisor (HU-21: Reiniciar Volumen) ---------------------
  reiniciarVolumen(onSuccess?: () => void, onError?: () => void): void {
    this.volumenTotalLitros.set(0);
    if (this.modoSimulacion()) {
      onSuccess?.();
      return;
    }
    this.sensoresUseCase.resetearVolumen().subscribe({
      next: () => {
        this.volumenTotalLitros.set(0);
        onSuccess?.();
      },
      error: () => {
        this.volumenTotalLitros.set(0);
        onError?.();
      },
    });
  }

  setApiUrl(url: string): void {
    if (typeof localStorage !== 'undefined') localStorage.setItem('api_url', url);
    this.apiUrl.set(url);
  }

  setIp(espIndex: number, ip: string): void {
    if (typeof localStorage !== 'undefined') localStorage.setItem(`esp32_${espIndex}_ip`, ip);
    if (espIndex === 1) this.ipEsp1.set(ip);
    else if (espIndex === 2) this.ipEsp2.set(ip);
    else if (espIndex === 3) this.ipEsp3.set(ip);
  }

  private getApiUrl(): string {
    const porDefecto = 'http://localhost:8001';
    return typeof localStorage !== 'undefined' ? localStorage.getItem('api_url') || porDefecto : porDefecto;
  }

  private getInitialIp(espIndex: number, defaultIp: string): string {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(`esp32_${espIndex}_ip`) : null;
    return saved || defaultIp;
  }
}
