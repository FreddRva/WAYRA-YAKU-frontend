import { Component, Input, Output, EventEmitter, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { SensorData } from '../../modelos/sensor.model';
import {
  MaintenanceService,
  SensorMaintenanceRecord,
  TipoAccionMantenimiento,
} from '../../../../core/servicios/maintenance.service';

type FiltroNodo = 'todos' | 'ESP32-01' | 'ESP32-02' | 'ESP32-03' | 'atencion';
type VistaMant = 'sensores' | 'historial';

interface SensorVistaUnificada {
  live: SensorData;
  db: SensorMaintenanceRecord;
}

const SUGERENCIA_NOTA: Readonly<Record<string, string>> = {
  ph: 'Calibración en dos puntos con solución buffer pH 7.0 y pH 4.0; electrodo limpio.',
  turbidez: 'Limpieza óptica del sensor infrarrojo y verificación con agua destilada (0 NTU).',
  tds: 'Verificación de sonda de conductividad con solución patrón TDS y ajuste de lectura.',
  caudal: 'Inspección del rotor magnético de efecto Hall y limpieza de sedimentos en tubería.',
  agua: 'Limpieza de pistas conductoras doradas y verificación de respuesta ante humedad.',
  suelo: 'Inspección del encapsulado capacitivo anticorrosión y verificación de sellado.',
  temperatura: 'Inspección física de ventilación y contraste térmico del módulo DHT22.',
  humedad: 'Verificación de membrana capacitiva y descarte de condensación en caja.',
  presion: 'Verificación de bus I2C y lectura barométrica de referencia en estación.',
  aire: 'Limpieza superficial del fotodiodo UV y verificación de exposición solar.',
  sedimento: 'Precalentamiento del sensor MQ135 y verificación de línea base de aire.',
  temp_liquido: 'Inspección de sonda sumergible IP68 y sellado de cableado.',
};

@Component({
  selector: 'app-maintenance-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, DecimalPipe, DatePipe, MatIconModule],
  template: `
    <div class="flex flex-col gap-5">
      <!-- AVISO DE GUARDADO -->
      @if (maint.ultimoAviso(); as aviso) {
        <div class="px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-mono flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <mat-icon class="!w-4 !h-4 !text-[16px]">check_circle</mat-icon>
            <span>{{ aviso }}</span>
          </div>
          <span class="text-[10px] opacity-80">{{ maint.conectadoBD() ? 'BD REMOTA' : 'RESPALDO LOCAL' }}</span>
        </div>
      }

      <!-- RESUMEN GENERAL DE MANTENIMIENTO -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="eng-panel p-4 flex flex-col gap-1">
          <span class="text-[10px] font-mono font-semibold uppercase tracking-widest text-slate-400">Sensores Instalados</span>
          <div class="flex items-baseline justify-between mt-1">
            <span class="text-2xl font-mono font-bold text-slate-100">{{ sensoresCombinados().length }}</span>
            <span class="text-[11px] font-mono text-slate-400">3 nodos ESP32</span>
          </div>
        </div>

        <div class="eng-panel p-4 flex flex-col gap-1">
          <span class="text-[10px] font-mono font-semibold uppercase tracking-widest text-slate-400">Salud Promedio</span>
          <div class="flex items-baseline justify-between mt-1">
            <span class="text-2xl font-mono font-bold text-emerald-400">{{ saludPromedio() | number:'1.0-1' }}%</span>
            <span class="text-[11px] font-mono text-emerald-400/80">{{ maint.logs().length }} intervenciones</span>
          </div>
        </div>

        <div class="eng-panel p-4 flex flex-col gap-1">
          <span class="text-[10px] font-mono font-semibold uppercase tracking-widest text-slate-400">Próximos a Calibrar</span>
          <div class="flex items-baseline justify-between mt-1">
            <span class="text-2xl font-mono font-bold text-amber-400">{{ proximosACalibrar() }}</span>
            <span class="text-[11px] font-mono text-amber-400/80">≤ 30 días o &lt; 92%</span>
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

      <!-- PANEL PRINCIPAL DE GESTIÓN DE MANTENIMIENTO -->
      <div class="eng-panel p-0 overflow-hidden">
        <!-- CABECERA Y CONMUTADOR DE VISTAS -->
        <div class="px-5 py-4 border-b border-white/8 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400 shrink-0">
              <mat-icon class="!w-5 !h-5 !text-[20px]">build</mat-icon>
            </div>
            <div>
              <h2 class="m-0 text-sm font-sans font-bold text-slate-100 uppercase tracking-wider">
                Gestión y Mantenimiento de Sensores
              </h2>
              <p class="m-0 text-[11px] text-slate-400 mt-0.5">
                Ciclo de vida, desgaste, calibraciones registradas y diagnóstico de transductores
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <!-- Estado de Base de Datos -->
            <button
              type="button"
              (click)="maint.sincronizar()"
              title="Sincronizar con base de datos del servidor"
              class="px-2.5 py-1.5 rounded-lg border text-[10px] font-mono font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              [ngClass]="maint.conectadoBD()
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.08]'"
            >
              <span class="w-1.5 h-1.5 rounded-full" [ngClass]="maint.conectadoBD() ? 'bg-emerald-400' : 'bg-amber-400'"></span>
              <span>{{ maint.cargando() ? 'Sincronizando…' : (maint.conectadoBD() ? 'BD Conectada' : 'Respaldo Local') }}</span>
              <mat-icon class="!w-3.5 !h-3.5 !text-[14px]">sync</mat-icon>
            </button>

            <!-- Pestañas: Sensores vs Historial BD -->
            <div class="flex items-center gap-1 bg-[#0b0f14] border border-white/8 rounded-xl p-1">
              <button
                type="button"
                (click)="vistaActiva.set('sensores')"
                class="px-3 py-1.5 rounded-lg text-[11px] font-mono font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
                [ngClass]="vistaActiva() === 'sensores' ? 'bg-slate-100 text-slate-900' : 'text-slate-400 hover:text-white'"
              >
                <mat-icon class="!w-3.5 !h-3.5 !text-[14px]">sensors</mat-icon>
                Sensores ({{ sensoresCombinados().length }})
              </button>
              <button
                type="button"
                (click)="vistaActiva.set('historial')"
                class="px-3 py-1.5 rounded-lg text-[11px] font-mono font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
                [ngClass]="vistaActiva() === 'historial' ? 'bg-slate-100 text-slate-900' : 'text-slate-400 hover:text-white'"
              >
                <mat-icon class="!w-3.5 !h-3.5 !text-[14px]">history</mat-icon>
                Historial ({{ maint.logs().length }})
              </button>
            </div>
          </div>
        </div>

        <!-- VISTA 1: TARJETAS DE SENSORES Y VIDA ÚTIL -->
        @if (vistaActiva() === 'sensores') {
          <!-- Barra de Filtros y Búsqueda -->
          <div class="px-5 pt-4 flex flex-wrap items-center justify-between gap-3">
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

            <div class="relative w-full sm:w-64">
              <mat-icon class="!w-4 !h-4 !text-[16px] text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">search</mat-icon>
              <input
                type="text"
                [ngModel]="busqueda()"
                (ngModelChange)="busqueda.set($event)"
                placeholder="Buscar sensor o modelo..."
                class="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[#0b0f14] border border-white/10 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-sky-500"
              />
            </div>
          </div>

          <!-- GRILLA DE TARJETAS -->
          <div class="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            @for (item of sensoresFiltrados(); track item.live.id) {
              <div class="rounded-xl bg-[#0d1218] border p-4 flex flex-col gap-3 transition-colors"
                   [ngClass]="esAnomalo(item.live) ? 'border-red-500/40' : necesitaAtencionPronta(item) ? 'border-amber-500/35' : 'border-white/8 hover:border-white/15'">

                <!-- Cabecera del sensor -->
                <div class="flex items-start justify-between gap-2">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-9 h-9 rounded-lg bg-white/[0.04] border border-white/8 flex items-center justify-center shrink-0 text-slate-300">
                      <mat-icon class="!w-4 !h-4 !text-[18px]">{{ item.live.icono }}</mat-icon>
                    </div>
                    <div class="min-w-0">
                      <h3 class="m-0 text-sm font-semibold text-slate-100 truncate">{{ item.db.nombre }}</h3>
                      <span class="text-[11px] font-mono text-slate-400 block truncate">{{ item.db.modelo }}</span>
                    </div>
                  </div>
                  <span class="px-2 py-0.5 rounded text-[10px] font-mono font-semibold border shrink-0"
                        [ngClass]="claseBadgeEstado(item)">
                    {{ textoEstadoSensor(item) }}
                  </span>
                </div>

                <!-- Qué está pasando con el sensor -->
                <div class="p-2.5 rounded-lg text-[11px] leading-snug border"
                     [ngClass]="esAnomalo(item.live) ? 'bg-red-500/10 border-red-500/25 text-red-200' : necesitaAtencionPronta(item) ? 'bg-amber-500/10 border-amber-500/20 text-amber-100' : 'bg-white/[0.02] border-white/6 text-slate-300'">
                  <span class="block text-[9px] font-mono uppercase tracking-wider text-slate-400 mb-0.5">Estado Operativo</span>
                  {{ diagnosticoSensor(item) }}
                </div>

                <!-- Lectura en vivo + Nodo + Instalación -->
                <div class="grid grid-cols-3 gap-2 text-[11px] font-mono bg-[#11161d] rounded-lg p-2.5 border border-white/6">
                  <div>
                    <span class="block text-[9px] text-slate-500 uppercase">Lectura</span>
                    <b class="text-slate-100">{{ item.live.valor | number:'1.1-2' }} {{ item.live.unidad }}</b>
                  </div>
                  <div>
                    <span class="block text-[9px] text-slate-500 uppercase">Nodo</span>
                    <b class="text-sky-300">{{ item.db.esp_origen }}</b>
                  </div>
                  <div>
                    <span class="block text-[9px] text-slate-500 uppercase">Instalado</span>
                    <b class="text-slate-300">{{ item.db.fecha_instalacion }}</b>
                  </div>
                </div>

                <!-- Barras de Salud y Vida Útil -->
                <div class="flex flex-col gap-2.5">
                  <div>
                    <div class="flex items-center justify-between text-[10px] font-mono mb-1">
                      <span class="text-slate-400 uppercase">Salud del Transductor</span>
                      <b [ngClass]="claseSalud(item.db.salud_porcentaje)">{{ item.db.salud_porcentaje }}%</b>
                    </div>
                    <div class="w-full h-1.5 bg-white/8 rounded-full overflow-hidden">
                      <div class="h-full rounded-full transition-all duration-500"
                           [ngClass]="fondoSalud(item.db.salud_porcentaje)"
                           [style.width.%]="item.db.salud_porcentaje"></div>
                    </div>
                  </div>

                  <div>
                    <div class="flex items-center justify-between text-[10px] font-mono mb-1">
                      <span class="text-slate-400 uppercase">Vida Útil ({{ item.db.vida_util_meses }} meses)</span>
                      <span class="text-slate-300">{{ item.db.horas_operativas | number:'1.0-0' }} h · Rest. {{ vidaRestantePct(item.db) }}%</span>
                    </div>
                    <div class="w-full h-1.5 bg-white/8 rounded-full overflow-hidden">
                      <div class="h-full bg-sky-500 rounded-full transition-all duration-500"
                           [style.width.%]="vidaRestantePct(item.db)"></div>
                    </div>
                  </div>
                </div>

                <!-- Próximo Mantenimiento y Tipo -->
                <div class="flex flex-col gap-1 text-[11px] pt-2 border-t border-white/6">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-slate-400">Próximo mant.:</span>
                    <span class="font-mono font-semibold text-amber-300 text-right truncate">{{ item.db.proximo_mantenimiento }}</span>
                  </div>
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-slate-400">Tipo físico:</span>
                    <span class="text-slate-300 text-right truncate">{{ item.db.tipo_sensor }}</span>
                  </div>
                </div>

                <!-- Acciones -->
                <div class="mt-auto pt-2 flex items-center gap-2">
                  <button
                    type="button"
                    (click)="abrirModalIntervencion(item)"
                    class="flex-1 py-1.5 px-3 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <mat-icon class="!w-3.5 !h-3.5 !text-[14px]">build_circle</mat-icon>
                    Registrar Mant.
                  </button>
                  <button
                    type="button"
                    (click)="abrirDetalle.emit(item.live)"
                    class="py-1.5 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-slate-200 text-[11px] font-mono font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1"
                  >
                    <mat-icon class="!w-3.5 !h-3.5 !text-[14px]">show_chart</mat-icon>
                    Señal
                  </button>
                </div>
              </div>
            } @empty {
              <div class="col-span-full py-10 text-center text-slate-400 text-xs font-mono">
                No se encontraron sensores que coincidan con el filtro seleccionado.
              </div>
            }
          </div>
        }

        <!-- VISTA 2: HISTORIAL DE INTERVENCIONES (BASE DE DATOS) -->
        @if (vistaActiva() === 'historial') {
          <div class="p-5 flex flex-col gap-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-2">
                <label class="text-[11px] font-mono text-slate-400 uppercase">Filtrar sensor:</label>
                <select
                  [ngModel]="filtroLogSensor()"
                  (ngModelChange)="filtroLogSensor.set($event)"
                  class="bg-[#0b0f14] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-500"
                >
                  <option value="todos">Todos los sensores</option>
                  @for (s of sensoresCombinados(); track s.live.id) {
                    <option [value]="s.live.id">{{ s.db.nombre }}</option>
                  }
                </select>
              </div>

              <button
                type="button"
                (click)="maint.exportarLogsCsv()"
                [disabled]="maint.logs().length === 0"
                class="px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] disabled:opacity-40 border border-white/10 text-xs font-mono font-semibold text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <mat-icon class="!w-4 !h-4 !text-[16px]">download</mat-icon>
                Exportar Historial CSV
              </button>
            </div>

            <div class="overflow-x-auto max-h-[420px] overflow-y-auto rounded-xl border border-white/8">
              <table class="w-full text-left border-collapse whitespace-nowrap">
                <thead class="sticky top-0 bg-[#0b0f14] z-10 border-b border-white/10">
                  <tr class="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                    <th class="py-3 px-4 font-semibold">Fecha / Hora</th>
                    <th class="py-3 px-4 font-semibold">Sensor</th>
                    <th class="py-3 px-4 font-semibold">Acción</th>
                    <th class="py-3 px-4 font-semibold">Técnico</th>
                    <th class="py-3 px-4 font-semibold">Salud</th>
                    <th class="py-3 px-4 font-semibold">Observación Técnica</th>
                  </tr>
                </thead>
                <tbody class="text-xs divide-y divide-white/6">
                  @for (log of logsFiltrados(); track log.id) {
                    <tr class="hover:bg-white/[0.03] transition-colors">
                      <td class="py-3 px-4 font-mono text-slate-400">{{ log.fecha | date:'dd/MM/yyyy HH:mm' }}</td>
                      <td class="py-3 px-4 font-semibold text-slate-100">{{ log.sensor_nombre }}</td>
                      <td class="py-3 px-4">
                        <span class="px-2 py-0.5 rounded text-[10px] font-mono font-semibold border"
                              [ngClass]="claseTipoAccion(log.tipo_accion)">
                          {{ log.tipo_accion }}
                        </span>
                      </td>
                      <td class="py-3 px-4 font-mono text-slate-300">{{ log.tecnico }}</td>
                      <td class="py-3 px-4 font-mono">
                        <span class="text-slate-400">{{ log.salud_anterior }}%</span>
                        <span class="text-slate-500 mx-1">→</span>
                        <b class="text-emerald-400">{{ log.salud_nueva }}%</b>
                      </td>
                      <td class="py-3 px-4 text-slate-300 whitespace-normal max-w-md">{{ log.nota }}</td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="6" class="py-12 text-center text-slate-400 font-mono text-xs">
                        Aún no hay intervenciones registradas. Usa el botón "Registrar Mant." en cualquier sensor para guardar un registro en base de datos.
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }
      </div>
    </div>

    <!-- MODAL PARA REGISTRAR INTERVENCIÓN DE MANTENIMIENTO EN BASE DE DATOS -->
    @if (sensorModal(); as target) {
      <div class="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" (click)="cerrarModal()">
        <div class="w-full max-w-lg rounded-2xl bg-[#11161d] border border-white/12 shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden"
             (click)="$event.stopPropagation()">
          <!-- Header -->
          <div class="px-5 py-4 border-b border-white/8 flex items-center justify-between">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
                <mat-icon class="!w-5 !h-5 !text-[20px]">build</mat-icon>
              </div>
              <div>
                <h3 class="m-0 text-sm font-bold text-slate-100">Registrar Mantenimiento</h3>
                <span class="text-[11px] font-mono text-slate-400">{{ target.db.nombre }} · {{ target.db.esp_origen }}</span>
              </div>
            </div>
            <button type="button" (click)="cerrarModal()" class="text-slate-400 hover:text-white cursor-pointer p-1">
              <mat-icon class="!w-5 !h-5 !text-[20px]">close</mat-icon>
            </button>
          </div>

          <!-- Form -->
          <div class="p-5 flex flex-col gap-4">
            <!-- Tipo de Acción -->
            <div>
              <label class="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-2">Tipo de Intervención</label>
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                @for (acc of tiposAccion; track acc) {
                  <button
                    type="button"
                    (click)="seleccionarAccion(acc)"
                    class="py-2 px-2.5 rounded-lg text-[11px] font-mono font-semibold border transition-colors cursor-pointer"
                    [ngClass]="formAccion === acc ? 'bg-sky-500/20 border-sky-400 text-sky-200' : 'bg-[#0b0f14] border-white/10 text-slate-400 hover:text-white'"
                  >
                    {{ acc }}
                  </button>
                }
              </div>
              @if (formAccion === 'Reemplazo') {
                <p class="text-[11px] text-amber-300/90 mt-2 mb-0 font-mono">
                  * Al registrar un reemplazo se reinician las horas operativas a 0 h y se actualiza la fecha de instalación a hoy.
                </p>
              }
            </div>

            <!-- Salud Resultante -->
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="text-[10px] font-mono uppercase tracking-wider text-slate-400">Salud Resultante del Sensor</label>
                <span class="text-xs font-mono font-bold text-emerald-400">{{ formSalud }}%</span>
              </div>
              <input
                type="range"
                min="50"
                max="100"
                [(ngModel)]="formSalud"
                class="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            <!-- Nota Técnica -->
            <div>
              <label class="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">Observación Técnica</label>
              <textarea
                rows="3"
                [(ngModel)]="formNota"
                placeholder="Describe el trabajo realizado (solución buffer usada, limpieza, cambio de sonda...)"
                class="w-full rounded-lg bg-[#0b0f14] border border-white/10 p-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-sky-500 resize-none"
              ></textarea>
            </div>
          </div>

          <!-- Footer -->
          <div class="px-5 py-3.5 border-t border-white/8 bg-[#0d1218] flex items-center justify-end gap-2">
            <button
              type="button"
              (click)="cerrarModal()"
              class="px-4 py-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              (click)="guardarIntervencion()"
              [disabled]="maint.guardando()"
              class="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <mat-icon class="!w-4 !h-4 !text-[16px]">save</mat-icon>
              {{ maint.guardando() ? 'Guardando…' : 'Guardar en Base de Datos' }}
            </button>
          </div>
        </div>
      </div>
    }
  `
})
export class MaintenanceDashboardComponent implements OnInit {
  readonly maint = inject(MaintenanceService);

  readonly sensoresLiveSig = signal<SensorData[]>([]);
  @Input({ required: true }) set sensores(valor: SensorData[]) {
    this.sensoresLiveSig.set(valor ?? []);
  }
  @Output() abrirDetalle = new EventEmitter<SensorData>();

  readonly vistaActiva = signal<VistaMant>('sensores');
  readonly filtroActivo = signal<FiltroNodo>('todos');
  readonly busqueda = signal<string>('');
  readonly filtroLogSensor = signal<string>('todos');

  readonly sensorModal = signal<SensorVistaUnificada | null>(null);
  readonly tiposAccion: readonly TipoAccionMantenimiento[] = ['Calibración', 'Limpieza', 'Inspección', 'Reemplazo'];
  formAccion: TipoAccionMantenimiento = 'Calibración';
  formSalud = 100;
  formNota = '';

  readonly filtros: ReadonlyArray<{ id: FiltroNodo; etiqueta: string }> = [
    { id: 'todos', etiqueta: 'Todos (12)' },
    { id: 'atencion', etiqueta: 'Requieren Atención' },
    { id: 'ESP32-01', etiqueta: 'ESP32-01' },
    { id: 'ESP32-02', etiqueta: 'ESP32-02' },
    { id: 'ESP32-03', etiqueta: 'ESP32-03' },
  ];

  ngOnInit(): void {
    this.maint.sincronizar();
  }

  readonly sensoresCombinados = computed<SensorVistaUnificada[]>(() => {
    const liveList = this.sensoresLiveSig();
    const dbMap = new Map(this.maint.sensores().map((d) => [d.sensor_id, d]));
    return liveList.map((live) => {
      const db = dbMap.get(live.id) ?? {
        sensor_id: live.id,
        nombre: live.nombre,
        modelo: live.subtitulo,
        tipo_sensor: live.tipoSensor || 'Transductor industrial',
        esp_origen: live.espOrigen || 'ESP32-01',
        fase: live.fase || 'Fase 01: Pre-Filtración',
        fecha_instalacion: live.fechaInstalacion || '14/10/2026',
        vida_util_meses: live.vidaUtilMeses ?? 24,
        horas_operativas: live.horasOperativas ?? 720,
        salud_porcentaje: live.saludPorcentaje ?? 95,
        frecuencia_mant_dias: 90,
        proximo_mantenimiento: live.proximoMantenimiento || 'En 90 días',
        ultima_calibracion: null,
        estado_fisico: 'operativo',
        observaciones: '',
      };
      return { live, db };
    });
  });

  readonly sensoresFiltrados = computed(() => {
    const lista = this.sensoresCombinados();
    const f = this.filtroActivo();
    const q = this.busqueda().trim().toLowerCase();

    return lista.filter((item) => {
      if (f === 'atencion' && !(this.esAnomalo(item.live) || this.necesitaAtencionPronta(item))) return false;
      if (f.startsWith('ESP32') && item.db.esp_origen !== f) return false;
      if (q) {
        const texto = `${item.db.nombre} ${item.db.modelo} ${item.db.tipo_sensor} ${item.db.esp_origen}`.toLowerCase();
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  });

  readonly logsFiltrados = computed(() => {
    const filtro = this.filtroLogSensor();
    const todos = this.maint.logs();
    return filtro === 'todos' ? todos : todos.filter((l) => l.sensor_id === filtro);
  });

  readonly saludPromedio = computed(() => {
    const lista = this.sensoresCombinados();
    if (lista.length === 0) return 0;
    return lista.reduce((acc, it) => acc + it.db.salud_porcentaje, 0) / lista.length;
  });

  readonly proximosACalibrar = computed(() =>
    this.sensoresCombinados().filter((it) => this.necesitaAtencionPronta(it)).length
  );

  readonly conAlerta = computed(() =>
    this.sensoresCombinados().filter((it) => this.esAnomalo(it.live)).length
  );

  esAnomalo(s: SensorData): boolean {
    return s.estado === 'anomalia' || s.estado === 'alerta';
  }

  necesitaAtencionPronta(item: SensorVistaUnificada): boolean {
    if (item.db.ultima_calibracion && item.db.salud_porcentaje >= 95) return false;
    const prox = (item.db.proximo_mantenimiento || '').toLowerCase();
    const match = prox.match(/(\d+)\s*d[ií]as/);
    return (match ? Number(match[1]) <= 30 : false) || item.db.salud_porcentaje < 92;
  }

  vidaRestantePct(db: SensorMaintenanceRecord): number {
    const horasTotales = Math.max(1, db.vida_util_meses * 30 * 24);
    const restante = Math.max(0, Math.min(100, ((horasTotales - db.horas_operativas) / horasTotales) * 100));
    return Math.round(restante);
  }

  textoEstadoSensor(item: SensorVistaUnificada): string {
    if (this.esAnomalo(item.live)) return 'INCIDENCIA';
    if (this.necesitaAtencionPronta(item)) return 'CALIBRAR PRONTO';
    return 'OPERATIVO';
  }

  claseBadgeEstado(item: SensorVistaUnificada): string {
    if (this.esAnomalo(item.live)) return 'bg-red-500/15 border-red-500/35 text-red-300';
    if (this.necesitaAtencionPronta(item)) return 'bg-amber-500/15 border-amber-500/35 text-amber-300';
    return 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300';
  }

  diagnosticoSensor(item: SensorVistaUnificada): string {
    if (this.esAnomalo(item.live)) {
      return `Lectura actual (${item.live.valor} ${item.live.unidad}) fuera de tolerancia nominal. Verificar obstrucción, cableado en ${item.db.esp_origen} o recalibrar transductor.`;
    }
    if (item.db.observaciones) {
      return item.db.observaciones;
    }
    if (this.necesitaAtencionPronta(item)) {
      return `Desgaste acumulado detectado (salud ${item.db.salud_porcentaje}%). Programar mantenimiento preventivo: ${item.db.proximo_mantenimiento}.`;
    }
    return `Señal estable en ${item.db.fase}. Sin deriva ni ruido eléctrico anómalo en las últimas lecturas.`;
  }

  claseSalud(pct: number): string {
    return pct >= 90 ? 'text-emerald-400' : pct >= 75 ? 'text-amber-400' : 'text-red-400';
  }

  fondoSalud(pct: number): string {
    return pct >= 90 ? 'bg-emerald-500' : pct >= 75 ? 'bg-amber-500' : 'bg-red-500';
  }

  claseTipoAccion(tipo: string): string {
    if (tipo === 'Calibración') return 'bg-sky-500/15 border-sky-500/30 text-sky-300';
    if (tipo === 'Limpieza') return 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300';
    if (tipo === 'Reemplazo') return 'bg-amber-500/15 border-amber-500/30 text-amber-300';
    return 'bg-white/10 border-white/15 text-slate-200';
  }

  abrirModalIntervencion(item: SensorVistaUnificada): void {
    this.sensorModal.set(item);
    this.formAccion = item.live.id === 'turbidez' || item.live.id === 'agua' ? 'Limpieza' : 'Calibración';
    this.formSalud = 100;
    this.formNota = SUGERENCIA_NOTA[item.live.id] ?? 'Revisión y mantenimiento preventivo completado.';
  }

  seleccionarAccion(acc: TipoAccionMantenimiento): void {
    this.formAccion = acc;
    if (acc === 'Reemplazo' || acc === 'Calibración' || acc === 'Limpieza') {
      this.formSalud = 100;
    }
  }

  cerrarModal(): void {
    this.sensorModal.set(null);
  }

  guardarIntervencion(): void {
    const target = this.sensorModal();
    if (!target) return;
    this.maint.registrarIntervencion(
      {
        sensor_id: target.db.sensor_id,
        tipo_accion: this.formAccion,
        nota: this.formNota.trim(),
        salud_nueva: this.formSalud,
      },
      () => this.cerrarModal(),
    );
  }
}
