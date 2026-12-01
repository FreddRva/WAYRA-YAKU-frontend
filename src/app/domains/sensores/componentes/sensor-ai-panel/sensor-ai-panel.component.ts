import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { TelemetryStateService } from '../../../../core/servicios/telemetry-state.service';
import { EscenarioSimulacion } from '../../../../core/estado/simulador-ia';

@Component({
  selector: 'app-sensor-ai-panel',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  template: `
    <div class="h-full bg-black/40 backdrop-blur-[30px] border border-white/5 rounded-3xl overflow-hidden flex flex-col shadow-[0_15px_40px_-10px_rgba(0,0,0,0.8),inset_0_1px_1px_rgba(255,255,255,0.1)] relative">
      <!-- Decorator -->
      <div class="absolute top-0 right-0 w-32 h-32 blur-[60px] rounded-full pointer-events-none transition-colors duration-700"
           [ngClass]="aiData?.is_anomaly ? 'bg-red-500/15' : 'bg-sky-500/10'"></div>

      <!-- HEADER -->
      <div class="px-5 pt-5 pb-4 border-b border-white/5 flex items-center justify-between relative z-10">
        <div>
          <div class="flex items-center gap-2 mb-1">
            <div class="w-1.5 h-1.5 rounded-full" [ngClass]="aiData?.is_anomaly ? 'bg-red-500 animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.8)]' : 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]'"></div>
            <span class="text-[9px] font-mono font-bold tracking-[0.18em] text-white/40 uppercase">Isolation Forest + MAD</span>
          </div>
          <h3 class="m-0 text-[13px] font-sans font-bold text-white/90 tracking-widest uppercase">
            Diagnóstico IA
          </h3>
        </div>
        <div class="text-right">
          <span class="block text-[9px] font-mono font-bold tracking-[0.2em] text-white/30 uppercase mb-0.5">SCORE</span>
          <span class="text-lg font-mono font-bold" [ngClass]="aiData?.is_anomaly ? 'text-red-400' : 'text-emerald-400'">
            {{ (aiData?.anomaly_score | number:'1.2-2') || '0.14' }}
          </span>
        </div>
      </div>

      <!-- BODY -->
      <div class="p-5 flex-1 relative z-10 flex flex-col gap-4 overflow-y-auto">
        @if (aiData) {
          @if (aiData.is_anomaly) {
            <div class="border-l-[3px] border-red-500/80 pl-3.5 py-1">
              <span class="text-[10px] font-bold tracking-widest text-red-400 uppercase block mb-1.5">Divergencia Crítica Detectada</span>
              <p class="text-[11px] text-white/75 m-0 leading-relaxed font-sans">
                {{ telemetry.detalleIA()?.explicacionTecnica || 'Variación fisicoquímica fuera del umbral estocástico proyectado por Isolation Forest y el filtro MAD.' }}
              </p>
            </div>

            <div class="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25">
              <span class="text-[9px] font-mono font-bold text-amber-300 uppercase tracking-wider block mb-1">Prescripción Operativa IA (HU-63)</span>
              <p class="text-[11px] text-amber-100/90 m-0 leading-snug">
                {{ telemetry.detalleIA()?.recomendacionOperativa }}
              </p>
            </div>

            <div>
              <span class="text-[9px] font-bold tracking-[0.2em] text-white/30 uppercase block mb-2">Sensores Fuera de Patrón</span>
              <div class="flex flex-wrap gap-1.5">
                @for (s of aiData.anomalous_sensors; track s) {
                  <span class="text-[10px] font-mono font-bold text-red-300 uppercase bg-red-500/15 border border-red-500/30 px-2.5 py-1 rounded-lg">
                    {{ s }} · ERR
                  </span>
                }
              </div>
            </div>
          } @else {
            <div class="border-l-[3px] border-emerald-400/80 pl-3.5 py-1">
              <span class="text-[10px] font-bold tracking-widest text-emerald-400 uppercase block mb-1.5">Estado Operativo Óptimo</span>
              <p class="text-[11px] text-white/65 m-0 leading-relaxed font-sans">
                {{ telemetry.detalleIA()?.explicacionTecnica || 'La firma multivariable opera dentro de los márgenes de normalidad del filtro MAD y límites ECA-Agua.' }}
              </p>
            </div>
          }

          <!-- Métricas Matemáticas en Vivo del Motor IA -->
          @if (telemetry.detalleIA(); as det) {
            <div class="p-3 rounded-xl bg-white/[0.03] border border-white/10 font-mono text-[10px] flex flex-col gap-1.5">
              <span class="text-[9px] font-bold text-sky-400 uppercase tracking-wider">Cálculo en Vivo (Ventana W={{ det.ventanaMuestras }})</span>
              <div class="flex justify-between text-white/70">
                <span>Z-Score MAD máx:</span>
                <b [ngClass]="det.madZScoreMax > 3.5 ? 'text-red-400' : 'text-emerald-400'">{{ det.madZScoreMax | number:'1.2-2' }} (Umbral 3.5)</b>
              </div>
              <div class="flex justify-between text-white/70">
                <span>Isolation Score:</span>
                <b class="text-white/90">{{ det.mlScore | number:'1.2-2' }}</b>
              </div>
              <div class="flex justify-between text-white/70">
                <span>Desv. Robusta σ(MAD):</span>
                <b class="text-white/90">{{ det.sigmaMad | number:'1.2-2' }}</b>
              </div>
            </div>
          }

          <!-- Simulador Rápido de Escenarios -->
          <div class="mt-auto pt-2 border-t border-white/10 flex flex-col gap-1.5">
            <span class="text-[9px] font-mono font-bold tracking-wider text-white/40 uppercase">Simular Escenario en Vivo</span>
            <div class="grid grid-cols-2 gap-1.5">
              <button type="button" (click)="simular('normal')"
                class="px-2 py-1.5 rounded-lg text-[10px] font-mono font-bold border transition-colors cursor-pointer"
                [ngClass]="telemetry.escenarioSimulado() === 'normal' ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300' : 'bg-white/5 border-white/10 text-white/60 hover:text-white'">
                Normal (ECA)
              </button>
              <button type="button" (click)="simular('turbidez')"
                class="px-2 py-1.5 rounded-lg text-[10px] font-mono font-bold border transition-colors cursor-pointer"
                [ngClass]="telemetry.escenarioSimulado() === 'turbidez' ? 'bg-red-500/20 border-red-500/50 text-red-300' : 'bg-white/5 border-white/10 text-white/60 hover:text-white'">
                Pico Turbidez
              </button>
              <button type="button" (click)="simular('ph')"
                class="px-2 py-1.5 rounded-lg text-[10px] font-mono font-bold border transition-colors cursor-pointer"
                [ngClass]="telemetry.escenarioSimulado() === 'ph' ? 'bg-amber-500/20 border-amber-500/50 text-amber-300' : 'bg-white/5 border-white/10 text-white/60 hover:text-white'">
                pH Ácido (4.8)
              </button>
              <button type="button" (click)="simular('hidraulica')"
                class="px-2 py-1.5 rounded-lg text-[10px] font-mono font-bold border transition-colors cursor-pointer"
                [ngClass]="telemetry.escenarioSimulado() === 'hidraulica' ? 'bg-purple-500/20 border-purple-500/50 text-purple-300' : 'bg-white/5 border-white/10 text-white/60 hover:text-white'">
                Falla Caudal
              </button>
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class SensorAiPanelComponent {
  @Input() aiData: any;
  readonly telemetry = inject(TelemetryStateService);

  simular(escenario: EscenarioSimulacion): void {
    this.telemetry.setEscenarioSimulacion(escenario);
  }
}
