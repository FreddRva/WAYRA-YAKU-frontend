import { Component, Input } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import {
  NivelAlertaOperativa,
  PronosticoOperativo,
} from '../../../../core/estado/pronostico-operativo';

@Component({
  selector: 'app-pronostico-operativo',
  standalone: true,
  imports: [CommonModule, DatePipe],
  template: `
    @if (pronostico && pronostico.fases.length > 0) {
      <section class="w-full eng-panel p-0 overflow-hidden pronostico-scada" aria-label="Evaluación operativa integral de las 3 fases">
        <!-- BARRA SUPERIOR DE CONSOLA -->
        <header class="px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <span class="w-2 h-2 rounded-[2px] shrink-0" [ngClass]="indicador(pronostico.estadoGeneral)"></span>
            <h2 class="m-0 text-[13px] font-sans font-semibold text-slate-100 tracking-[0.06em] uppercase">
              Evaluación Operativa Integral
            </h2>
            <span class="hidden sm:inline text-white/15">|</span>
            <span class="hidden sm:inline text-[11px] font-mono text-slate-400 truncate">
              {{ pronostico.resumenEjecutivo }}
            </span>
          </div>

          <div class="flex items-center gap-3 font-mono text-[11px] shrink-0 tabular-nums">
            <span class="hidden md:inline text-slate-500">
              12 SENSORES · {{ pronostico.actualizadoEn | date:'HH:mm:ss' }}
            </span>
            <span class="px-2 py-0.5 rounded-[4px] border text-[10px] font-semibold uppercase tracking-wider"
                  [ngClass]="etiquetaNivel(pronostico.estadoGeneral)">
              {{ pronostico.etiquetaGeneral }}
            </span>
          </div>
        </header>

        <!-- CUERPO ASIMÉTRICO CON SEPARADORES HAIRLINE: IZQUIERDA 3 FASES (12 SENSORES) · DERECHA DIRECTIVAS -->
        <div class="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-white/[0.08]">

          <!-- COLUMNA IZQUIERDA (5/12): RESUMEN DE LAS 3 FASES Y SUS 12 SENSORES -->
          <div class="xl:col-span-5 divide-y divide-white/[0.08]">
            @for (fase of pronostico.fases; track fase.codigo) {
              <div class="px-5 py-3.5 flex flex-col gap-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] font-mono font-semibold uppercase tracking-[0.1em] text-slate-300">
                    {{ fase.codigo }} · {{ fase.nombre }}
                  </span>
                  <span class="text-[10px] font-mono font-semibold uppercase shrink-0" [ngClass]="textoNivel(fase.nivel)">
                    {{ fase.estadoTexto }}
                  </span>
                </div>

                <dl class="m-0 grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-2 font-mono text-[11px] tabular-nums">
                  @for (m of fase.metricas; track m.etiqueta) {
                    <div class="min-w-0">
                      <dt class="text-[9px] text-slate-500 uppercase truncate">{{ m.etiqueta }}</dt>
                      <dd class="m-0 font-semibold mt-0.5 truncate"
                          [ngClass]="m.nivel === 'critico' ? 'text-red-400' : m.nivel === 'preventivo' ? 'text-amber-300' : 'text-slate-100'">
                        {{ m.valor }}
                      </dd>
                      @if (m.detalle) {
                        <span class="block text-[9px] text-slate-500 truncate">{{ m.detalle }}</span>
                      }
                    </div>
                  }
                </dl>
              </div>
            }
          </div>

          <!-- COLUMNA DERECHA (7/12): BITÁCORA DE DIRECTIVAS Y RECOMENDACIONES DE TURNO -->
          <div class="xl:col-span-7 flex flex-col">
            <div class="px-5 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-white/[0.015] scada-subhead">
              <span class="text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-slate-400">
                Directivas y Recomendaciones de Turno (Fases 01 · 02 · 03)
              </span>
              <span class="hidden sm:inline text-[10px] font-mono text-slate-500 uppercase">
                Fase · Prioridad · Ventana
              </span>
            </div>

            <div class="divide-y divide-white/[0.06] flex-1">
              @for (rec of pronostico.recomendaciones; track rec.id) {
                <div class="px-5 py-3.5 grid grid-cols-1 sm:grid-cols-[126px_1fr_98px] gap-2 sm:gap-4 items-start hover:bg-white/[0.02] transition-colors">
                  <div class="flex items-center gap-1.5 pt-0.5 font-mono text-[10px]">
                    <span class="text-slate-400 font-semibold shrink-0">{{ rec.fase }}</span>
                    <span class="px-1.5 py-0.5 rounded-[3px] border font-semibold uppercase tracking-wider shrink-0"
                          [ngClass]="etiquetaNivel(rec.nivel)">
                      {{ codigoNivel(rec.nivel) }}
                    </span>
                  </div>

                  <div class="min-w-0">
                    <p class="m-0 text-[13px] font-medium text-slate-100 leading-snug">
                      {{ rec.titulo }}
                    </p>
                    <p class="m-0 text-[12px] text-slate-400 leading-relaxed mt-0.5">
                      {{ rec.detalle }}
                    </p>
                  </div>

                  <div class="sm:text-right font-mono text-[10px] text-slate-500 uppercase tracking-wide pt-0.5 tabular-nums">
                    {{ rec.horizonte }}
                  </div>
                </div>
              }
            </div>
          </div>

        </div>
      </section>
    }
  `
})
export class PronosticoOperativoComponent {
  @Input({ required: true }) pronostico!: PronosticoOperativo;

  indicador(nivel: NivelAlertaOperativa): string {
    if (nivel === 'critico') return 'bg-red-500';
    if (nivel === 'preventivo') return 'bg-amber-400';
    return 'bg-emerald-500';
  }

  textoNivel(nivel: NivelAlertaOperativa): string {
    if (nivel === 'critico') return 'text-red-400';
    if (nivel === 'preventivo') return 'text-amber-300';
    return 'text-emerald-400';
  }

  etiquetaNivel(nivel: NivelAlertaOperativa): string {
    if (nivel === 'critico') return 'bg-red-500/10 border-red-500/30 text-red-300';
    if (nivel === 'preventivo') return 'bg-amber-500/10 border-amber-500/30 text-amber-300';
    return 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300';
  }

  codigoNivel(nivel: NivelAlertaOperativa): string {
    if (nivel === 'critico') return 'CRÍT.';
    if (nivel === 'preventivo') return 'PREV.';
    return 'OK';
  }
}
