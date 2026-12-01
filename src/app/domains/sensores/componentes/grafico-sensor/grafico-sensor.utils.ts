import * as echarts from 'echarts/core';
import type { EChartsCoreOption } from 'echarts/core';
import type { SeriesOption } from 'echarts';
import { CapasIA } from './grafico-ia.utils';
import { calcularEstadisticas, formatearValor } from './grafico-datos.utils';
import { ContextoGrafico, DatosGrafico, Estadisticas, PuntoXY } from './grafico.types';
import { LimiteNormativo, evaluarNorma, limiteNormativo } from '../../utilidades/norma-eca';

export { mapLogField } from './grafico-datos.utils';

const ACENTOS: Readonly<Record<string, string>> = {
  temperatura: '#fb923c', humedad: '#34d399', tds: '#a78bfa', ph: '#f472b6',
  suelo: '#a3e635', presion: '#818cf8', aire: '#2dd4bf', turbidez: '#eab308',
  agua: '#38bdf8', caudal: '#f43f5e', sedimento: '#d97706', temp_liquido: '#ef4444',
};

export function getAccentColor(sensorId: string): string {
  return ACENTOS[sensorId] ?? '#38bdf8';
}

export function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

interface RangoY { min: number; max: number }

interface TooltipParam {
  seriesId?: string;
  seriesName?: string;
  color?: string;
  value?: unknown;
}

/** Rango del eje Y: datos + capas visibles + límites normativos, con margen y sin cruzar el cero sin necesidad. */
export function calcularRangoY(valores: readonly number[], limite: LimiteNormativo | null, refP95?: number): RangoY {
  const todos = [...valores].filter((v) => typeof v === 'number' && !isNaN(v) && isFinite(v));
  if (todos.length === 0) return { min: 0, max: 1 };

  const dataLo = Math.min(...todos);
  const dataHi = Math.max(...todos);
  const span = dataHi - dataLo || Math.abs(dataHi) * 0.1 || 1;

  let lo = dataLo;
  let hi = dataHi;

  if (limite?.min !== undefined) {
    if (limite.min <= dataLo + span * 2.5 && limite.min >= dataLo - span * 4) {
      lo = Math.min(lo, limite.min);
    }
  }
  if (limite?.max !== undefined) {
    if (limite.max >= dataHi - span * 2.5 && limite.max <= dataHi + span * 4) {
      hi = Math.max(hi, limite.max);
    }
  }
  if (refP95 !== undefined && refP95 > 0) {
    if (refP95 <= dataHi + span * 3.5) {
      hi = Math.max(hi, refP95);
    }
  }

  const holgura = Math.max(span * 0.15, 0.15);
  const finalMin = lo >= 0 ? Math.max(0, +(lo - holgura).toFixed(2)) : +(lo - holgura).toFixed(2);
  const finalMax = +(hi + holgura).toFixed(2);

  return { min: finalMin, max: finalMax };
}

function formatoHora(ctx: ContextoGrafico, ts: number): string {
  const largo = ctx.ventana.duracionMs >= 8 * 3_600_000;
  return echarts.format.formatTime(largo ? 'dd/MM hh:mm' : 'hh:mm:ss', ts);
}

function filaTooltip(color: string, nombre: string, valor: number, unidad: string, acento: string): string {
  return `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:24px;margin-top:6px;font-size:13px">
      <span style="display:flex;align-items:center;gap:8px;color:#94a3b8">
        <span style="width:8px;height:8px;border-radius:50%;background:${color}"></span>${nombre}
      </span>
      <b style="color:#fff;font-family:'JetBrains Mono',monospace">${formatearValor(valor)}
        <span style="color:${acento};font-size:10px">${unidad}</span></b>
    </div>`;
}

function insigniaEstado(anomalo: boolean, norma: string): string {
  const estado = anomalo
    ? '<span style="color:#f87171">● Fuera de rango</span>'
    : '<span style="color:#34d399">● Normal</span>';
  const eca = norma === 'sin-norma' ? '' : norma === 'cumple'
    ? ' · <span style="color:#34d399">Cumple ECA</span>'
    : ' · <span style="color:#fbbf24">Excede ECA</span>';
  return `<div style="margin-top:8px;font-size:10px;letter-spacing:.4px">${estado}${eca}</div>`;
}

/** Tooltip enriquecido: valor, estado IA, cumplimiento normativo y desviación respecto al promedio de la ventana. */
function crearFormateador(ctx: ContextoGrafico, datos: DatosGrafico, stats: Estadisticas) {
  const acento = getAccentColor(ctx.sensor.id);
  return (raw: unknown): string => {
    const params = (Array.isArray(raw) ? raw : [raw]) as TooltipParam[];
    const principal = params.find((p) => p.seriesId === 'principal');
    if (!principal) return '';
    const [ts, valor] = principal.value as PuntoXY;
    const delta = valor - stats.promedio;
    const comparado = params.find((p) => p.seriesId === 'comparado');
    const cabecera = `<div style="font:11px 'JetBrains Mono',monospace;color:#64748b">${formatoHora(ctx, ts)}</div>`;
    let html = cabecera + filaTooltip(principal.color ?? acento, ctx.sensor.nombre, valor, ctx.sensor.unidad, acento);
    if (comparado && ctx.comparado) {
      const [, v2] = comparado.value as PuntoXY;
      html += filaTooltip(comparado.color ?? '#fff', ctx.comparado.nombre, v2, ctx.comparado.unidad, '#94a3b8');
    }
    html += `<div style="margin-top:6px;font-size:10px;color:#64748b">Δ vs prom. ventana: ${delta >= 0 ? '+' : ''}${formatearValor(delta)} ${ctx.sensor.unidad}</div>`;
    if (ctx.eficiencia && ctx.eficiencia.p95Referencia > 0) {
      html += `<div style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.08);font-size:10px;color:#38bdf8;font-family:'JetBrains Mono',monospace">
        <span>● Retención P95 (${ctx.eficiencia.etiqueta}): <b style="color:#fff">${ctx.eficiencia.porcentaje.toFixed(1)}%</b></span>
        <div style="font-size:9px;color:#94a3b8;margin-top:2px">Agua Cruda Ref: ${formatearValor(ctx.eficiencia.p95Referencia)} ${ctx.sensor.unidad} · Salida: ${formatearValor(valor)} ${ctx.sensor.unidad}</div>
      </div>`;
    }
    return html + insigniaEstado(datos.anomaliasTs.has(ts), evaluarNorma(ctx.sensor.id, valor));
  };
}

function marcasNorma(ctx: ContextoGrafico, limite: LimiteNormativo | null, ultimo: number | null): SeriesOption['markLine'] {
  const lineas: Array<Record<string, unknown>> = [];
  if (ctx.capas.norma && limite) {
    const estilo = { lineStyle: { color: 'rgba(251,191,36,0.7)', type: 'dashed', width: 1 } };
    if (limite.min !== undefined) lineas.push({ yAxis: limite.min, name: limite.etiqueta, ...estilo });
    if (limite.max !== undefined) lineas.push({ yAxis: limite.max, name: limite.etiqueta, ...estilo });
  }
  if (ctx.eficiencia && ctx.eficiencia.p95Referencia > 0) {
    lineas.push({
      yAxis: ctx.eficiencia.p95Referencia,
      name: `P95 Cruda: ${formatearValor(ctx.eficiencia.p95Referencia)} (${ctx.eficiencia.porcentaje.toFixed(1)}% Ret.)`,
      lineStyle: { color: 'rgba(56, 189, 248, 0.75)', type: 'dashed', width: 1.5 },
      label: {
        show: true,
        position: 'insideEndTop',
        formatter: () => `P95 Cruda: ${formatearValor(ctx.eficiencia!.p95Referencia)} ${ctx.sensor.unidad} (${ctx.eficiencia!.porcentaje.toFixed(1)}% Ret.)`,
        color: '#38bdf8',
        fontSize: 10,
        fontFamily: 'JetBrains Mono',
      },
    });
  }
  if (ultimo !== null) {
    lineas.push({
      yAxis: ultimo,
      lineStyle: { color: getAccentColor(ctx.sensor.id), type: 'solid', width: 1, opacity: 0.6 },
      label: { formatter: () => formatearValor(ultimo) },
    });
  }
  return {
    symbol: ['none', 'none'], silent: true, animation: false,
    label: { show: true, position: 'insideEndTop', color: '#fbbf24', fontSize: 10, fontFamily: 'JetBrains Mono', formatter: '{b}' },
    data: lineas,
  } as SeriesOption['markLine'];
}

function franjaNorma(ctx: ContextoGrafico, limite: LimiteNormativo | null, rango: RangoY): SeriesOption['markArea'] {
  if (!ctx.capas.norma || !limite) return undefined;
  const desde = limite.min ?? rango.min;
  const hasta = limite.max ?? rango.max;
  return {
    silent: true,
    itemStyle: { color: 'rgba(52, 211, 153, 0.07)' },
    data: [[{ yAxis: desde }, { yAxis: hasta }]],
  } as SeriesOption['markArea'];
}

function seriePrincipal(ctx: ContextoGrafico, datos: DatosGrafico, rango: RangoY): SeriesOption {
  const acento = getAccentColor(ctx.sensor.id);
  const limite = limiteNormativo(ctx.sensor.id);
  const ultimo = datos.principal.length ? datos.principal[datos.principal.length - 1][1] : null;
  return {
    id: 'principal', name: ctx.sensor.nombre, type: 'line', data: datos.principal,
    sampling: 'lttb', showSymbol: false, smooth: 0.25, yAxisIndex: 0, z: 5,
    lineStyle: { width: 2.2, color: acento },
    itemStyle: { color: acento },
    areaStyle: {
      color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
        { offset: 0, color: hexToRgba(acento, 0.28) },
        { offset: 1, color: hexToRgba(acento, 0.02) },
      ]),
    },
    markLine: marcasNorma(ctx, limite, ultimo),
    markArea: franjaNorma(ctx, limite, rango),
  };
}

function serieComparada(ctx: ContextoGrafico, datos: DatosGrafico): SeriesOption[] {
  if (!ctx.comparado) return [];
  const color = getAccentColor(ctx.comparado.id);
  return [{
    id: 'comparado', name: ctx.comparado.nombre, type: 'line', data: datos.comparado,
    sampling: 'lttb', showSymbol: false, smooth: 0.25, yAxisIndex: 1, z: 4,
    lineStyle: { width: 1.8, color, type: 'solid' }, itemStyle: { color },
  }];
}

function seriePulso(datos: DatosGrafico, acento: string): SeriesOption[] {
  if (datos.principal.length === 0) return [];
  return [{
    id: 'pulso', name: 'Última lectura', type: 'effectScatter', data: [datos.principal[datos.principal.length - 1]],
    symbolSize: 8, itemStyle: { color: acento }, rippleEffect: { brushType: 'stroke', scale: 4 }, z: 7,
  }];
}

function ejeValor(posicion: 'left' | 'right', color: string, rango?: RangoY) {
  return {
    type: 'value' as const, position: posicion, scale: true, ...(rango ?? {}),
    axisLine: { show: false }, axisTick: { show: false },
    axisLabel: { color, fontFamily: 'JetBrains Mono', fontSize: 10, margin: 10 },
    splitLine: { show: posicion === 'right', lineStyle: { color: 'rgba(255,255,255,0.04)' } },
  };
}

function ventanaVisible(ctx: ContextoGrafico, datos: DatosGrafico): { startValue: number; endValue: number } {
  const fin = datos.principal.length ? datos.principal[datos.principal.length - 1][0] : Date.now();
  const holgura = ctx.capas.proyeccion ? ctx.ventana.horizonteMs : ctx.ventana.duracionMs * 0.02;
  return { startValue: fin - ctx.ventana.duracionMs, endValue: fin + holgura };
}

/** Construye la configuración completa de ECharts para el sensor, la ventana y las capas activas. */
export function construirOpciones(ctx: ContextoGrafico, datos: DatosGrafico, ia: CapasIA): EChartsCoreOption {
  const acento = getAccentColor(ctx.sensor.id);
  const stats = calcularEstadisticas(datos.principal);
  const limite = ctx.capas.norma ? limiteNormativo(ctx.sensor.id) : null;
  const rango = calcularRangoY([...datos.principal.map((p) => p[1]), ...ia.extremos], limite, ctx.eficiencia?.p95Referencia);
  const dobleEje = ctx.comparado !== null;

  return {
    animation: true,
    animationDuration: 350,
    animationEasing: 'cubicOut',
    animationDurationUpdate: 300,
    animationEasingUpdate: 'cubicOut',
    backgroundColor: 'transparent',
    grid: { left: dobleEje ? 48 : 16, right: 48, top: 16, bottom: 20, containLabel: true },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(8, 8, 10, 0.88)',
      borderColor: hexToRgba(acento, 0.4),
      borderWidth: 1,
      padding: [10, 14],
      extraCssText: 'backdrop-filter: blur(12px); border-radius: 12px; box-shadow: 0 12px 32px rgba(0,0,0,0.6);',
      axisPointer: { type: 'cross', label: { show: false }, crossStyle: { color: hexToRgba(acento, 0.5), type: 'dashed' } },
      formatter: crearFormateador(ctx, datos, stats),
    },
    xAxis: {
      type: 'time', boundaryGap: false, splitNumber: 6,
      axisLine: { lineStyle: { color: 'rgba(255,255,255,0.1)' } },
      axisLabel: { color: '#64748b', fontFamily: 'JetBrains Mono', fontSize: 10 },
      splitLine: { show: true, lineStyle: { color: 'rgba(255,255,255,0.03)', type: 'dashed' } },
    },
    yAxis: dobleEje
      ? [ejeValor('right', '#94a3b8', rango), ejeValor('left', getAccentColor(ctx.comparado!.id))]
      : [ejeValor('right', '#94a3b8', rango)],
    dataZoom: [{
      type: 'inside', xAxisIndex: 0, filterMode: 'none', zoomOnMouseWheel: true, moveOnMouseMove: true,
      ...(ctx.seguirVivo ? ventanaVisible(ctx, datos) : {}),
    }],
    series: [seriePrincipal(ctx, datos, rango), ...serieComparada(ctx, datos), ...ia.series, ...seriePulso(datos, acento)],
  };
}

/** Actualización incremental: no reemplaza dataZoom si el usuario está explorando manualmente. */
export function sinZoomManual(opciones: EChartsCoreOption, seguirVivo: boolean, inicial: boolean): EChartsCoreOption {
  if (seguirVivo || inicial) return opciones;
  const { dataZoom: _descartado, ...resto } = opciones as Record<string, unknown>;
  return resto;
}
