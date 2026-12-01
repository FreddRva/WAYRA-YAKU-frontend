import { Component, Input, Output, EventEmitter, signal, computed } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { SensorData } from '../../modelos/sensor.model';

type FiltroNodo = 'todos' | 'ESP32-01' | 'ESP32-02' | 'ESP32-03' | 'atencion';

interface RegistroCalibracion {
  fecha: string;
  nota: string;
}

const STORAGE_CALIBRACIONES = 'wayra_calibraciones_sensores';

@Component({
  selector: 'app-maintenance-dashboard',
  standalone: true,
  imports: [CommonModule, DecimalPipe, MatIconModule],
  template: `
    <div class="flex flex-col gap-5">
      <!-- RESUMEN GENERAL DE MANTENIMIENTO -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="eng-panel p-4 flex flex-col gap-1">
          <span class="text-[10px] font-mono font-semibold uppercase tracking-widest text-slate-400">Sensores Instalados</span>
          <div class="flex items-baseline justify-between mt-1">
            <span class="text-2xl font-mono font-bold text-slate-100">{{ sensoresSig().length }}</span>
            <span class="text-[11px] font-mono text-slate-400">3 nodos ESP32</span>
          </div>
        </div>

        <div class="eng-panel p-4 flex flex-col gap-1">
          <span class="text-[10px] font-mono font-semibold uppercase tracking-widest text-slate-400">Salud Promedio</span>
          <div class="flex items-baseline justify-between mt-1">
            <span class="text-2xl font-mono font-bold text-emerald-400">{{ saludPromedio() | number:'1.0-1' }}%</span>
            <span class="text-[11px] font-mono text-emerald-400/80">Flota operativa</span>
          </div>
        </div>

        <div class="eng-panel p-4 flex flex-col gap-1">
          <span class="text-[10px] font-mono font-semibold uppercase tracking-widest text-slate-400">Próximos a Calibrar</span>
          <div class="flex items-baseline justify-between mt-1">
            <span class="text-2xl font-mono font-bold text-amber-400">{{ proximosACalibrar() }}</span>
            <span class="text-[11px] font-mono text-amber-400/80">≤ 30 días</span>
          </div>
        </div>

        <div class="eng-panel p-4 flex flex-col gap-1">
          <span class="text-[10px] font-mono font-semibold uppercase tracking-widest text-slate-400">Sensores con Alerta</span>
          <div class="flex items-baseline justify-between mt-1">
            <span class="text-2xl font-mono font-bold" [ngClass]="conAlerta() > 0 ? 'text-red-400' : 'text-slate-100'">{{ conAlerta() }}</span>
            <span class="text-[11px] font-mono" [ngClass]="conAlerta() > 0 ? 'text-red-400' : 'text-emerald-400'">
              {{ conAlerta() > 0 ? 'Requiere revisión' : 'Sin incidencias' }}
            </span>
          </div>
        </div>
      </div>

      <!-- PANEL PRINCIPAL DE ESTADO Y VIDA ÚTIL DE SENSORES -->
      <div class="eng-panel p-0 overflow-hidden">
        <div class="px-5 py-4 border-b border-white/8 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400">
              <mat-icon class="!w-5 !h-5 !text-[20px]">build</mat-icon>
            </div>
            <div>
              <h2 class="m-0 text-sm font-sans font-bold text-slate-100 uppercase tracking-wider">
                Estado Técnico y Vida Útil de Sensores
              </h2>
              <p class="m-0 text-[11px] text-slate-400 mt-0.5">
                Seguimiento de desgaste, horas de operación, calibración y comportamiento de cada transductor
              </p>
            </div>
          </div>

          <!-- Filtros de Nodo / Atención -->
          <div class="flex flex-wrap items-center gap-1 bg-[#0b0f14] border border-white/8 rounded-xl p-1">
            @for (f of filtros; track f.id) {
              <button
                type="button"
                (click)="filtroActivo.set(f.id)"
                class="px-3 py-1.5 rounded-lg text-[11px] font-mono font-semibold transition-colors cursor-pointer"
                [ngClass]="filtroActivo() === f.id ? 'bg-slate-100 text-slate-900' : 'text-slate-400 hover:text-white hover:bg-white/5'"
              >
                {{ f.etiqueta }}
              </button>
            }
          </div>
        </div>

        <!-- GRILLA DE TARJETAS DE MANTENIMIENTO POR SENSOR -->
        <div class="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          @for (s of sensoresFiltrados(); track s.id) {
            <div class="rounded-xl bg-[#0d1218] border p-4 flex flex-col gap-3 transition-colors"
                 [ngClass]="esAnomalo(s) ? 'border-red-500/40' : necesitaAtencionPronta(s) ? 'border-amber-500/35' : 'border-white/8 hover:border-white/15'">

              <!-- Cabecera del sensor -->
              <div class="flex items-start justify-between gap-2">
                <div class="flex items-center gap-2.5 min-w-0">
                  <div class="w-9 h-9 rounded-lg bg-white/[0.04] border border-white/8 flex items-center justify-center shrink-0 text-slate-300">
                    <mat-icon class="!w-4 !h-4 !text-[18px]">{{ s.icono }}</mat-icon>
                  </div>
                  <div class="min-w-0">
                    <h3 class="m-0 text-sm font-semibold text-slate-100 truncate">{{ s.nombre }}</h3>
                    <span class="text-[11px] font-mono text-slate-400 block truncate">{{ s.subtitulo }}</span>
                  </div>
                </div>
                <span class="px-2 py-0.5 rounded text-[10px] font-mono font-semibold border shrink-0"
                      [ngClass]="claseBadgeEstado(s)">
                  {{ textoEstadoSensor(s) }}
                </span>
              </div>

              <!-- Qué está pasando con el sensor -->
              <div class="p-2.5 rounded-lg text-[11px] leading-snug border"
                   [ngClass]="esAnomalo(s) ? 'bg-red-500/10 border-red-500/25 text-red-200' : necesitaAtencionPronta(s) ? 'bg-amber-500/10 border-amber-500/20 text-amber-100' : 'bg-white/[0.02] border-white/6 text-slate-300'">
                <span class="block text-[9px] font-mono uppercase tracking-wider text-slate-400 mb-0.5">Diagnóstico del Sensor</span>
                {{ diagnosticoSensor(s) }}
              </div>

              <!-- Lectura en vivo + Nodo + Transductor -->
              <div class="grid grid-cols-3 gap-2 text-[11px] font-mono bg-[#11161d] rounded-lg p-2.5 border border-white/6">
                <div>
                  <span class="block text-[9px] text-slate-500 uppercase">Lectura</span>
                  <b class="text-slate-100">{{ s.valor | number:'1.1-2' }} {{ s.unidad }}</b>
                </div>
                <div>
                  <span class="block text-[9px] text-slate-500 uppercase">Nodo</span>
                  <b class="text-sky-300">{{ s.espOrigen || 'ESP32-01' }}</b>
                </div>
                <div>
                  <span class="block text-[9px] text-slate-500 uppercase">Instalado</span>
                  <b class="text-slate-300">{{ s.fechaInstalacion || '14/10/2026' }}</b>
                </div>
              </div>

              <!-- Barras de Salud y Vida Útil -->
              <div class="flex flex-col gap-2.5">
                <div>
                  <div class="flex items-center justify-between text-[10px] font-mono mb-1">
                    <span class="text-slate-400 uppercase">Salud del Transductor</span>
                    <b [ngClass]="claseSalud(saludEfectiva(s))">{{ saludEfectiva(s) }}%</b>
                  </div>
                  <div class="w-full h-1.5 bg-white/8 rounded-full overflow-hidden">
                    <div class="h-full rounded-full transition-all duration-500"
                         [ngClass]="fondoSalud(saludEfectiva(s))"
                         [style.width.%]="saludEfectiva(s)"></div>
                  </div>
                </div>

                <div>
                  <div class="flex items-center justify-between text-[10px] font-mono mb-1">
                    <span class="text-slate-400 uppercase">Vida Útil ({{ s.vidaUtilMeses || 24 }} meses)</span>
                    <span class="text-slate-300">{{ horasOperativas(s) }} hrs · Restante {{ vidaRestantePct(s) }}%</span>
                  </div>
                  <div class="w-full h-1.5 bg-white/8 rounded-full overflow-hidden">
                    <div class="h-full bg-sky-500 rounded-full transition-all duration-500"
                         [style.width.%]="vidaRestantePct(s)"></div>
                  </div>
                </div>
              </div>

              <!-- Próximo Mantenimiento y Tipo -->
              <div class="flex flex-col gap-1 text-[11px] pt-2 border-t border-white/6">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-slate-400">Próximo mant.:</span>
                  <span class="font-mono font-semibold text-amber-300 text-right truncate">{{ proximoMantenimientoEfectivo(s) }}</span>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-slate-400">Tipo físico:</span>
                  <span class="text-slate-300 text-right truncate">{{ s.tipoSensor || 'Transductor industrial' }}</span>
                </div>
              </div>

              <!-- Acciones -->
              <div class="mt-auto pt-2 flex items-center gap-2">
                <button
                  type="button"
                  (click)="registrarCalibracion(s)"
                  class="flex-1 py-1.5 px-3 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <mat-icon class="!w-3.5 !h-3.5 !text-[14px]">check_circle</mat-icon>
                  {{ calibraciones()[s.id] ? 'Recalibrar' : 'Registrar Mant.' }}
                </button>
                <button
                  type="button"
                  (click)="abrirDetalle.emit(s)"
                  class="py-1.5 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-slate-200 text-[11px] font-mono font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1"
                >
                  <mat-icon class="!w-3.5 !h-3.5 !text-[14px]">show_chart</mat-icon>
                  Señal
                </button>
              </div>
            </div>
          }
        </div>
      </div>
    </div>
  `
})
export class MaintenanceDashboardComponent {
  readonly sensoresSig = signal<SensorData[]>([]);
  @Input({ required: true }) set sensores(valor: SensorData[]) {
    this.sensoresSig.set(valor ?? []);
  }
  @Output() abrirDetalle = new EventEmitter<SensorData>();

  readonly filtroActivo = signal<FiltroNodo>('todos');
  readonly calibraciones = signal<Record<string, RegistroCalibracion>>(this.cargarCalibraciones());

  readonly filtros: ReadonlyArray<{ id: FiltroNodo; etiqueta: string }> = [
    { id: 'todos', etiqueta: 'Todos (12)' },
    { id: 'atencion', etiqueta: 'Requieren Atención' },
    { id: 'ESP32-01', etiqueta: 'ESP32-01' },
    { id: 'ESP32-02', etiqueta: 'ESP32-02' },
    { id: 'ESP32-03', etiqueta: 'ESP32-03' },
  ];

  readonly sensoresFiltrados = computed(() => {
    const lista = this.sensoresSig();
    const f = this.filtroActivo();
    if (f === 'todos') return lista;
    if (f === 'atencion') return lista.filter((s) => this.esAnomalo(s) || this.necesitaAtencionPronta(s));
    return lista.filter((s) => s.espOrigen === f);
  });

  readonly saludPromedio = computed(() => {
    const lista = this.sensoresSig();
    if (lista.length === 0) return 0;
    return lista.reduce((acc, s) => acc + this.saludEfectiva(s), 0) / lista.length;
  });

  readonly proximosACalibrar = computed(() =>
    this.sensoresSig().filter((s) => this.necesitaAtencionPronta(s)).length
  );

  readonly conAlerta = computed(() =>
    this.sensoresSig().filter((s) => this.esAnomalo(s)).length
  );

  esAnomalo(s: SensorData): boolean {
    return s.estado === 'anomalia' || s.estado === 'alerta';
  }

  necesitaAtencionPronta(s: SensorData): boolean {
    if (this.calibraciones()[s.id]) return false;
    const prox = (s.proximoMantenimiento || '').toLowerCase();
    const match = prox.match(/(\d+)\s*d[ií]as/);
    return (match ? Number(match[1]) <= 30 : false) || (s.saludPorcentaje ?? 95) < 92;
  }

  saludEfectiva(s: SensorData): number {
    return this.calibraciones()[s.id] ? 100 : (s.saludPorcentaje ?? 95);
  }

  horasOperativas(s: SensorData): number {
    return s.horasOperativas ?? 720;
  }

  vidaRestantePct(s: SensorData): number {
    const meses = s.vidaUtilMeses ?? 24;
    const horasTotales = meses * 30 * 24;
    const usadas = this.horasOperativas(s);
    const restante = Math.max(0, Math.min(100, ((horasTotales - usadas) / horasTotales) * 100));
    return Math.round(restante);
  }

  proximoMantenimientoEfectivo(s: SensorData): string {
    const cal = this.calibraciones()[s.id];
    if (cal) return `Calibrado (${cal.fecha})`;
    return s.proximoMantenimiento || 'En 90 días';
  }

  textoEstadoSensor(s: SensorData): string {
    if (this.esAnomalo(s)) return 'INCIDENCIA';
    if (this.necesitaAtencionPronta(s)) return 'CALIBRAR PRONTO';
    return 'OPERATIVO';
  }

  claseBadgeEstado(s: SensorData): string {
    if (this.esAnomalo(s)) return 'bg-red-500/15 border-red-500/35 text-red-300';
    if (this.necesitaAtencionPronta(s)) return 'bg-amber-500/15 border-amber-500/35 text-amber-300';
    return 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300';
  }

  diagnosticoSensor(s: SensorData): string {
    if (this.esAnomalo(s)) {
      return `Lectura actual (${s.valor} ${s.unidad}) fuera de tolerancia nominal. Verificar obstrucción, cableado en ${s.espOrigen || 'ESP32'} o recalibrar el electrodo.`;
    }
    if (this.calibraciones()[s.id]) {
      return `Mantenimiento registrado el ${this.calibraciones()[s.id].fecha}. Transductor verificado y operando con señal estable.`;
    }
    if (this.necesitaAtencionPronta(s)) {
      return `Desgaste acumulado detectado (salud ${this.saludEfectiva(s)}%). Programar mantenimiento preventivo: ${s.proximoMantenimiento}.`;
    }
    return `Señal estable en ${s.fase || 'planta'}. Sin deriva ni ruido eléctrico anómalo en las últimas lecturas.`;
  }

  claseSalud(pct: number): string {
    return pct >= 90 ? 'text-emerald-400' : pct >= 75 ? 'text-amber-400' : 'text-red-400';
  }

  fondoSalud(pct: number): string {
    return pct >= 90 ? 'bg-emerald-500' : pct >= 75 ? 'bg-amber-500' : 'bg-red-500';
  }

  registrarCalibracion(s: SensorData): void {
    const ahora = new Date();
    const fecha = `${ahora.getDate().toString().padStart(2, '0')}/${(ahora.getMonth() + 1).toString().padStart(2, '0')}/${ahora.getFullYear()}`;
    const actualizado = {
      ...this.calibraciones(),
      [s.id]: { fecha, nota: 'Calibración y verificación de transductor completada' }
    };
    this.calibraciones.set(actualizado);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_CALIBRACIONES, JSON.stringify(actualizado));
    }
  }

  private cargarCalibraciones(): Record<string, RegistroCalibracion> {
    if (typeof localStorage === 'undefined') return {};
    try {
      const raw = localStorage.getItem(STORAGE_CALIBRACIONES);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }
}
