import { Component, Input, signal } from '@angular/core';
import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import {
  NivelAlertaOperativa,
  PronosticoOperativo,
} from '../../../../core/estado/pronostico-operativo';
import { PronosticoHistorico } from '../../../../core/estado/pronostico-historico';

type VistaEvaluacion = 'realtime' | 'proyeccion';

@Component({
  selector: 'app-pronostico-operativo',
  standalone: true,
  imports: [CommonModule, DatePipe, DecimalPipe],
  template: `
    @if (pronostico && pronostico.fases.length > 0) {
      <section class="w-full eng-panel p-0 overflow-hidden pronostico-scada" aria-label="Evaluación operativa integral y proyección histórica">
        <!-- BARRA SUPERIOR DE CONSOLA -->
        <header class="px-5 py-3 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <span class="w-2 h-2 rounded-[2px] shrink-0" [ngClass]="indicador(pronostico.estadoGeneral)"></span>
            <h2 class="m-0 text-[13px] font-sans font-semibold text-slate-100 tracking-[0.06em] uppercase">
              Evaluación Operativa Integral
            </h2>
            <span class="hidden md:inline text-white/15">|</span>
            <span class="hidden md:inline text-[11px] font-mono text-slate-400 truncate">
              {{ vista() === 'realtime' ? pronostico.resumenEjecutivo : 'Proyección a 7 días y régimen mensual · Cachi-Apacheta' }}
            </span>
          </div>

          <div class="flex items-center gap-3 font-mono text-[11px] shrink-0 tabular-nums flex-wrap">
            <!-- SELECTOR DE PESTAÑA HAIRLINE -->
            <div class="inline-flex rounded-[4px] border border-white/[0.1] p-0.5 bg-white/[0.02] scada-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="vista() === 'realtime'"
                (click)="vista.set('realtime')"
                class="px-2.5 py-1 rounded-[3px] text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer"
                [ngClass]="vista() === 'realtime' ? 'scada-tab-active bg-slate-100 text-slate-900' : 'text-slate-400 hover:text-slate-200'">
                Tiempo real (3 fases)
              </button>
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="vista() === 'proyeccion'"
                (click)="vista.set('proyeccion')"
                class="px-2.5 py-1 rounded-[3px] text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer"
                [ngClass]="vista() === 'proyeccion' ? 'scada-tab-active bg-slate-100 text-slate-900' : 'text-slate-400 hover:text-slate-200'">
                Proyección 7 días y estacional
              </button>
            </div>

            <span class="hidden lg:inline text-slate-500">
              {{ pronostico.actualizadoEn | date:'HH:mm:ss' }}
            </span>
            <span class="px-2 py-0.5 rounded-[4px] border text-[10px] font-semibold uppercase tracking-wider"
                  [ngClass]="etiquetaNivel(pronostico.estadoGeneral)">
              {{ pronostico.etiquetaGeneral }}
            </span>
          </div>
        </header>

        <!-- VISTA 1: TIEMPO REAL (12 SENSORES · 3 FASES + DIRECTIVAS DE TURNO) -->
        @if (vista() === 'realtime') {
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
        } @else if (historico) {
          <!-- VISTA 2: PROYECCIÓN MULTIDIARIA (7 DÍAS) Y PATRÓN ESTACIONAL MENSUAL -->
          <div class="divide-y divide-white/[0.08]">

            <!-- FRANJA SUPERIOR: 3 BLOQUES DE ANÁLISIS PREDICTIVO -->
            <div class="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]">
              <!-- 1. PROYECCIÓN DE FILTRACIÓN (7 DÍAS) -->
              <div class="px-5 py-4 flex flex-col gap-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] font-mono font-semibold uppercase tracking-[0.1em] text-slate-300">
                    Filtración de Agua (Próximos 7 días)
                  </span>
                  <span class="text-[10px] font-mono font-semibold uppercase" [ngClass]="textoNivel(historico.filtracion_7d.nivel)">
                    {{ historico.filtracion_7d.nivel === 'optimo' ? 'ESTABLE' : historico.filtracion_7d.nivel === 'preventivo' ? 'PREVENTIVO' : 'ACCIÓN' }}
                  </span>
                </div>
                <dl class="m-0 grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
                  <div>
                    <dt class="text-[9px] text-slate-500 uppercase">Turb. Máx. 7d</dt>
                    <dd class="m-0 text-slate-100 font-semibold mt-0.5">{{ historico.filtracion_7d.turbidez_max_7d | number:'1.1-1' }} NTU</dd>
                  </div>
                  <div>
                    <dt class="text-[9px] text-slate-500 uppercase">pH / TDS Est.</dt>
                    <dd class="m-0 text-slate-100 font-semibold mt-0.5">{{ historico.filtracion_7d.ph_proyectado | number:'1.2-2' }} · {{ historico.filtracion_7d.tds_proyectado }}</dd>
                  </div>
                  <div>
                    <dt class="text-[9px] text-slate-500 uppercase">Retrolavado</dt>
                    <dd class="m-0 font-semibold mt-0.5"
                        [ngClass]="historico.filtracion_7d.dias_para_retrolavado <= 2 ? 'text-amber-300' : 'text-emerald-400'">
                      {{ historico.filtracion_7d.dias_para_retrolavado === 0 ? 'Hoy' : '~' + historico.filtracion_7d.dias_para_retrolavado + ' días' }}
                    </dd>
                  </div>
                </dl>
                <p class="m-0 text-[12px] text-slate-400 leading-relaxed">
                  {{ historico.filtracion_7d.resumen }}
                </p>
              </div>

              <!-- 2. LLUVIA Y HELADA (MAÑANA / 72 H) -->
              <div class="px-5 py-4 flex flex-col gap-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] font-mono font-semibold uppercase tracking-[0.1em] text-slate-300">
                    Lluvia y Helada (Mañana / 72 h)
                  </span>
                  <span class="text-[10px] font-mono font-semibold uppercase" [ngClass]="textoNivel(historico.clima_72h.nivel)">
                    {{ historico.clima_72h.nivel === 'optimo' ? 'MODERADO' : historico.clima_72h.nivel === 'preventivo' ? 'VIGILAR' : 'ALTO' }}
                  </span>
                </div>
                <dl class="m-0 grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
                  <div>
                    <dt class="text-[9px] text-slate-500 uppercase">Lluvia Mañana</dt>
                    <dd class="m-0 font-semibold mt-0.5"
                        [ngClass]="historico.clima_72h.prob_lluvia_manana >= 65 ? 'text-amber-300' : 'text-slate-100'">
                      {{ historico.clima_72h.prob_lluvia_manana }}%
                    </dd>
                  </div>
                  <div>
                    <dt class="text-[9px] text-slate-500 uppercase">Mín. Mañana</dt>
                    <dd class="m-0 text-slate-100 font-semibold mt-0.5">{{ historico.clima_72h.temp_min_manana | number:'1.1-1' }} °C</dd>
                  </div>
                  <div>
                    <dt class="text-[9px] text-slate-500 uppercase">Mín. 7 días</dt>
                    <dd class="m-0 font-semibold mt-0.5"
                        [ngClass]="historico.clima_72h.temp_min_7d <= 1.0 ? 'text-red-400' : historico.clima_72h.temp_min_7d <= 3.5 ? 'text-amber-300' : 'text-slate-100'">
                      {{ historico.clima_72h.temp_min_7d | number:'1.1-1' }} °C
                    </dd>
                  </div>
                </dl>
                <p class="m-0 text-[12px] text-slate-400 leading-relaxed">
                  {{ historico.clima_72h.resumen }}
                </p>
              </div>

              <!-- 3. RÉGIMEN ESTACIONAL (MES ANTERIOR -> ACTUAL -> PRÓXIMO) -->
              <div class="px-5 py-4 flex flex-col gap-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] font-mono font-semibold uppercase tracking-[0.1em] text-slate-300">
                    Comparativa Mensual Histórica
                  </span>
                  <span class="text-[10px] font-mono text-slate-500 uppercase">
                    {{ historico.estacional.mes_actual.regimen }}
                  </span>
                </div>
                <div class="grid grid-cols-3 gap-2 font-mono text-[10px] tabular-nums">
                  @for (mes of [historico.estacional.mes_anterior, historico.estacional.mes_actual, historico.estacional.mes_siguiente]; track mes.mes_num; let idx = $index) {
                    <div class="pt-1 border-t"
                         [ngClass]="idx === 1 ? 'border-slate-300/60' : 'border-white/[0.08]'">
                      <span class="block text-[9px] uppercase" [ngClass]="idx === 1 ? 'text-slate-100 font-semibold' : 'text-slate-500'">
                        {{ mes.mes_nombre.slice(0, 3) }} {{ idx === 0 ? '(ant.)' : idx === 1 ? '(act.)' : '(sig.)' }}
                      </span>
                      <span class="block text-slate-200 mt-0.5">Hel. {{ mes.noches_helada_pct }}%</span>
                      <span class="block text-slate-400">Llu. {{ mes.dias_lluvia_pct }}%</span>
                    </div>
                  }
                </div>
                <p class="m-0 text-[12px] text-slate-400 leading-relaxed">
                  {{ historico.estacional.resumen }}
                </p>
              </div>
            </div>

            <!-- TABLA COMPACTA DE PROYECCIÓN DIARIA (PRÓXIMOS 7 DÍAS) -->
            <div class="overflow-x-auto">
              <div class="px-5 py-2.5 border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2 bg-white/[0.015] scada-subhead">
                <span class="text-[10px] font-mono font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Pronóstico Diario Integrado (Clima y Filtración · Próximos 7 días)
                </span>
                <span class="text-[10px] font-mono text-slate-500 tabular-nums">
                  Base histórica: {{ historico.base_historica.registros_historicos | number }} registros horarios + {{ historico.base_historica.dias_recientes_bd }} día(s) recientes en BD
                </span>
              </div>

              <table class="w-full text-left border-collapse font-mono text-[11px] tabular-nums">
                <thead>
                  <tr class="border-b border-white/[0.08] text-[10px] text-slate-500 uppercase tracking-wider">
                    <th class="py-2.5 px-5 font-semibold">Día</th>
                    <th class="py-2.5 px-3 font-semibold">Temp. Mín / Máx</th>
                    <th class="py-2.5 px-3 font-semibold">Prob. Lluvia</th>
                    <th class="py-2.5 px-3 font-semibold">Prob. Helada</th>
                    <th class="py-2.5 px-3 font-semibold">Turbidez Est.</th>
                    <th class="py-2.5 px-3 font-semibold">pH / TDS Est.</th>
                    <th class="py-2.5 px-5 font-semibold text-right">Impacto en Filtración</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-white/[0.06]">
                  @for (d of historico.pronostico_dias; track d.fecha) {
                    <tr class="hover:bg-white/[0.02] transition-colors">
                      <td class="py-2.5 px-5 font-semibold text-slate-100 whitespace-nowrap">{{ d.etiqueta }}</td>
                      <td class="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                        <span [ngClass]="d.temp_min <= 1.0 ? 'text-red-400 font-semibold' : d.temp_min <= 3.0 ? 'text-amber-300' : 'text-slate-200'">
                          {{ d.temp_min | number:'1.1-1' }}°
                        </span>
                        / {{ d.temp_max | number:'1.1-1' }} °C
                      </td>
                      <td class="py-2.5 px-3 whitespace-nowrap"
                          [ngClass]="d.prob_lluvia >= 65 ? 'text-amber-300 font-semibold' : 'text-slate-300'">
                        {{ d.prob_lluvia }}%
                      </td>
                      <td class="py-2.5 px-3 whitespace-nowrap"
                          [ngClass]="d.prob_helada >= 50 ? 'text-red-400 font-semibold' : d.prob_helada >= 30 ? 'text-amber-300' : 'text-slate-400'">
                        {{ d.prob_helada }}%
                      </td>
                      <td class="py-2.5 px-3 whitespace-nowrap"
                          [ngClass]="d.turbidez_est > 5.0 ? 'text-red-400 font-semibold' : d.turbidez_est > 3.6 ? 'text-amber-300' : 'text-slate-200'">
                        {{ d.turbidez_est | number:'1.1-1' }} NTU
                      </td>
                      <td class="py-2.5 px-3 text-slate-400 whitespace-nowrap">
                        {{ d.ph_est | number:'1.2-2' }} · {{ d.tds_est }} ppm
                      </td>
                      <td class="py-2.5 px-5 text-right whitespace-nowrap">
                        <span class="px-2 py-0.5 rounded-[3px] border text-[10px] font-semibold uppercase tracking-wider"
                              [ngClass]="etiquetaNivel(d.riesgo)">
                          {{ d.estado_filtro }}
                        </span>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

          </div>
        }
      </section>
    }
  `
})
export class PronosticoOperativoComponent {
  @Input({ required: true }) pronostico!: PronosticoOperativo;
  @Input() historico: PronosticoHistorico | null = null;

  readonly vista = signal<VistaEvaluacion>('realtime');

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
