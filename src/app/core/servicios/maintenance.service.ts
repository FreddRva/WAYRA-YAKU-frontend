import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, finalize, timeout } from 'rxjs/operators';
import { of } from 'rxjs';
import { TelemetryStateService } from './telemetry-state.service';
import { AuthService } from './auth.service';
import { INITIAL_SENSORS } from '../estado/telemetria.store';

export type TipoAccionMantenimiento = 'Calibración' | 'Limpieza' | 'Inspección' | 'Reemplazo';

export interface SensorMaintenanceRecord {
  sensor_id: string;
  nombre: string;
  modelo: string;
  tipo_sensor: string;
  esp_origen: string;
  fase: string;
  fecha_instalacion: string;
  vida_util_meses: number;
  horas_operativas: number;
  salud_porcentaje: number;
  frecuencia_mant_dias: number;
  proximo_mantenimiento: string;
  ultima_calibracion?: string | null;
  estado_fisico: string;
  observaciones: string;
}

export interface MaintenanceLogRecord {
  id: number;
  sensor_id: string;
  sensor_nombre: string;
  tipo_accion: TipoAccionMantenimiento | string;
  tecnico: string;
  nota: string;
  salud_anterior: number;
  salud_nueva: number;
  fecha: string;
}

export interface NuevaIntervencionPayload {
  sensor_id: string;
  tipo_accion: TipoAccionMantenimiento;
  nota: string;
  salud_nueva?: number;
}

const STORAGE_SENSORS = 'wayra_maint_sensors_v2';
const STORAGE_LOGS = 'wayra_maint_logs_v2';
const HTTP_TIMEOUT_MS = 6_000;

const FRECUENCIA_DEFECTO: Record<string, number> = {
  temperatura: 180,
  humedad: 180,
  agua: 90,
  suelo: 90,
  tds: 60,
  turbidez: 30,
  ph: 25,
  caudal: 120,
  presion: 365,
  aire: 180,
  sedimento: 60,
  temp_liquido: 180,
};

function generarCatalogoInicial(): SensorMaintenanceRecord[] {
  return INITIAL_SENSORS.map((s) => ({
    sensor_id: s.id,
    nombre: s.nombre,
    modelo: s.subtitulo,
    tipo_sensor: s.tipoSensor || 'Transductor industrial',
    esp_origen: s.espOrigen || 'ESP32-01',
    fase: s.fase || 'Fase 01: Pre-Filtración',
    fecha_instalacion: s.fechaInstalacion || '14/10/2026',
    vida_util_meses: s.vidaUtilMeses ?? 24,
    horas_operativas: s.horasOperativas ?? 720,
    salud_porcentaje: s.saludPorcentaje ?? 95,
    frecuencia_mant_dias: FRECUENCIA_DEFECTO[s.id] ?? 90,
    proximo_mantenimiento: s.proximoMantenimiento || 'En 90 días',
    ultima_calibracion: null,
    estado_fisico: (s.saludPorcentaje ?? 95) < 92 ? 'calibracion_proxima' : 'operativo',
    observaciones: '',
  }));
}

@Injectable({ providedIn: 'root' })
export class MaintenanceService {
  private readonly http = inject(HttpClient);
  private readonly telemetry = inject(TelemetryStateService);
  private readonly auth = inject(AuthService);

  readonly sensores = signal<SensorMaintenanceRecord[]>(this.cargarSensoresLocal());
  readonly logs = signal<MaintenanceLogRecord[]>(this.cargarLogsLocal());
  readonly conectadoBD = signal<boolean>(false);
  readonly cargando = signal<boolean>(false);
  readonly guardando = signal<boolean>(false);
  readonly ultimoAviso = signal<string | null>(null);

  /** Sincroniza catálogo de sensores e historial de intervenciones desde FastAPI (PostgreSQL/SQLite). */
  sincronizar(): void {
    const base = this.telemetry.apiUrl();
    if (!base) {
      this.conectadoBD.set(false);
      return;
    }

    this.cargando.set(true);
    this.http
      .get<SensorMaintenanceRecord[]>(`${base}/api/maintenance/sensors`)
      .pipe(
        timeout(HTTP_TIMEOUT_MS),
        catchError(() => {
          this.conectadoBD.set(false);
          return of(null);
        }),
        finalize(() => this.cargando.set(false)),
      )
      .subscribe((rows) => {
        if (rows && rows.length > 0) {
          this.conectadoBD.set(true);
          this.sensores.set(rows);
          this.guardarSensoresLocal(rows);
          this.cargarHistorialBD(base);
        }
      });
  }

  private cargarHistorialBD(base: string): void {
    this.http
      .get<MaintenanceLogRecord[]>(`${base}/api/maintenance/logs?limit=150`)
      .pipe(
        timeout(HTTP_TIMEOUT_MS),
        catchError(() => of(null)),
      )
      .subscribe((rows) => {
        if (rows) {
          this.logs.set(rows);
          this.guardarLogsLocal(rows);
        }
      });
  }

  /** Registra una intervención (Calibración, Limpieza, Inspección o Reemplazo) en BD y respalda localmente. */
  registrarIntervencion(payload: NuevaIntervencionPayload, onDone?: () => void): void {
    const tecnico = this.auth.currentUser()?.username || 'mantenimiento';
    const base = this.telemetry.apiUrl();
    const body = { ...payload, tecnico };

    this.guardando.set(true);
    this.http
      .post<MaintenanceLogRecord>(`${base}/api/maintenance/interventions`, body)
      .pipe(
        timeout(HTTP_TIMEOUT_MS),
        catchError(() => of(null)),
        finalize(() => {
          this.guardando.set(false);
          onDone?.();
        }),
      )
      .subscribe((logBD) => {
        if (logBD) {
          this.conectadoBD.set(true);
          this.logs.update((prev) => [logBD, ...prev]);
          this.guardarLogsLocal(this.logs());
          this.sincronizar();
          this.mostrarAviso(`Intervención guardada en base de datos (${logBD.sensor_nombre}).`);
        } else {
          // Respaldo automático si el servidor backend no está disponible
          this.conectadoBD.set(false);
          this.aplicarIntervencionLocal(payload, tecnico);
          this.mostrarAviso('Guardado en respaldo local (sin conexión al servidor de BD).');
        }
      });
  }

  private aplicarIntervencionLocal(payload: NuevaIntervencionPayload, tecnico: string): void {
    const ahora = new Date();
    const fechaStr = `${ahora.getDate().toString().padStart(2, '0')}/${(ahora.getMonth() + 1)
      .toString()
      .padStart(2, '0')}/${ahora.getFullYear()}`;

    let sensorNombre = payload.sensor_id;
    let saludAnterior = 95;
    let saludNueva = payload.salud_nueva ?? (payload.tipo_accion === 'Inspección' ? 96 : 100);

    const actualizados = this.sensores().map((s) => {
      if (s.sensor_id !== payload.sensor_id) return s;
      sensorNombre = s.nombre;
      saludAnterior = s.salud_porcentaje;
      saludNueva =
        payload.salud_nueva ??
        (payload.tipo_accion === 'Inspección' ? Math.min(100, Math.max(s.salud_porcentaje, 95)) : 100);

      const esReemplazo = payload.tipo_accion === 'Reemplazo';
      const proxMant = esReemplazo
        ? `En ${s.frecuencia_mant_dias} días (Sensor nuevo)`
        : payload.tipo_accion === 'Calibración' || payload.tipo_accion === 'Limpieza'
          ? `En ${s.frecuencia_mant_dias} días (${payload.tipo_accion} ${fechaStr})`
          : s.proximo_mantenimiento;

      return {
        ...s,
        salud_porcentaje: saludNueva,
        ultima_calibracion: ahora.toISOString(),
        estado_fisico: saludNueva >= 85 ? 'operativo' : 'en_revision',
        observaciones: payload.nota || `${payload.tipo_accion} realizada el ${fechaStr}`,
        horas_operativas: esReemplazo ? 0 : s.horas_operativas,
        fecha_instalacion: esReemplazo ? fechaStr : s.fecha_instalacion,
        proximo_mantenimiento: proxMant,
      };
    });

    this.sensores.set(actualizados);
    this.guardarSensoresLocal(actualizados);

    const nuevoLog: MaintenanceLogRecord = {
      id: Date.now(),
      sensor_id: payload.sensor_id,
      sensor_nombre: sensorNombre,
      tipo_accion: payload.tipo_accion,
      tecnico,
      nota: payload.nota || `${payload.tipo_accion} completada correctamente`,
      salud_anterior: saludAnterior,
      salud_nueva: saludNueva,
      fecha: ahora.toISOString(),
    };
    const logsNuevos = [nuevoLog, ...this.logs()];
    this.logs.set(logsNuevos);
    this.guardarLogsLocal(logsNuevos);
  }

  /** Exporta la bitácora completa de mantenimiento a CSV para auditoría. */
  exportarLogsCsv(): void {
    const filas = this.logs();
    if (filas.length === 0 || typeof document === 'undefined') return;
    const header = 'Fecha,Sensor,Accion,Tecnico,Salud Anterior (%),Salud Nueva (%),Observacion\n';
    const body = filas
      .map((l) => {
        const f = new Date(l.fecha).toLocaleString('es-PE');
        const notaLimpia = `"${(l.nota || '').replace(/"/g, '""')}"`;
        return `"${f}","${l.sensor_nombre}","${l.tipo_accion}","${l.tecnico}",${l.salud_anterior},${l.salud_nueva},${notaLimpia}`;
      })
      .join('\n');
    const blob = new Blob(['\ufeff' + header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mantenimiento_sensores_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  private mostrarAviso(msg: string): void {
    this.ultimoAviso.set(msg);
    setTimeout(() => {
      if (this.ultimoAviso() === msg) this.ultimoAviso.set(null);
    }, 4000);
  }

  private cargarSensoresLocal(): SensorMaintenanceRecord[] {
    if (typeof localStorage === 'undefined') return generarCatalogoInicial();
    try {
      const raw = localStorage.getItem(STORAGE_SENSORS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return generarCatalogoInicial();
  }

  private guardarSensoresLocal(rows: SensorMaintenanceRecord[]): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_SENSORS, JSON.stringify(rows));
    } catch {
      // ignore
    }
  }

  private cargarLogsLocal(): MaintenanceLogRecord[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const raw = localStorage.getItem(STORAGE_LOGS);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return [];
  }

  private guardarLogsLocal(rows: MaintenanceLogRecord[]): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_LOGS, JSON.stringify(rows.slice(0, 200)));
    } catch {
      // ignore
    }
  }
}
