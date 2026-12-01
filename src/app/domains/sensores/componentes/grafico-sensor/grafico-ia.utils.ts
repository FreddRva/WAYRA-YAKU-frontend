import type { SeriesOption } from 'echarts';
import { calcularEstadisticas, mediana, reducirBuckets } from './grafico-datos.utils';
import { CapasGrafico, PuntoXY } from './grafico.types';

const MAD_A_SIGMA = 1.4826;
const MAX_PUNTOS_ANALITICA = 800;
const MUESTRAS_REGRESION = 30;
const PASOS_PROYECCION = 24;
const ANOMALIAS_MAX_EFECTO = 40;

export interface BandaIA {
  inferior: PuntoXY[];
  ancho: PuntoXY[];
  /** Valores extremos, útiles para calcular el rango del eje Y. */
  extremos: number[];
}

export interface Proyeccion {
  central: PuntoXY[];
  inferior: PuntoXY[];
  ancho: PuntoXY[];
  extremos: number[];
}

/** Media móvil simple en O(n) con suma deslizante. */
export function calcularSMA(puntos: readonly PuntoXY[], ventana: number): PuntoXY[] {
  const salida: PuntoXY[] = [];
  let suma = 0;
  for (let i = 0; i < puntos.length; i++) {
    suma += puntos[i][1];
    if (i >= ventana) suma -= puntos[i - ventana][1];
    if (i >= ventana - 1) salida.push([puntos[i][0], suma / ventana]);
  }
  return salida;
}

/**
 * Banda de comportamiento normal: mediana móvil ± k·σ(MAD) sobre las `ventana` muestras previas.
 * Replica el criterio robusto del motor de IA (ventana de 30 muestras, σ = 1.4826·MAD).
 */
export function calcularBandaMAD(
  puntos: readonly PuntoXY[],
  ruidoMin: number,
  ventana = 30,
  k = 3.5,
): BandaIA {
  const inferior: PuntoXY[] = [];
  const ancho: PuntoXY[] = [];
  const extremos: number[] = [];
  for (let i = 5; i < puntos.length; i++) {
    const previos = puntos.slice(Math.max(0, i - ventana), i).map((p) => p[1]);
    const med = mediana(previos);
    const sigma = Math.max(mediana(previos.map((v) => Math.abs(v - med))) * MAD_A_SIGMA, ruidoMin);
    const lo = med - k * sigma;
    const hi = med + k * sigma;
    inferior.push([puntos[i][0], lo]);
    ancho.push([puntos[i][0], hi - lo]);
    extremos.push(lo, hi);
  }
  return { inferior, ancho, extremos };
}

/** Regresión lineal (mínimos cuadrados) con x en minutos. Devuelve pendiente y desviación residual. */
function ajustarTendencia(base: readonly PuntoXY[]): { pendiente: number; sigma: number } {
  const t0 = base[0][0];
  const xs = base.map((p) => (p[0] - t0) / 60_000);
  const ys = base.map((p) => p[1]);
  const n = base.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const sxy = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0);
  const pendiente = sxx === 0 ? 0 : sxy / sxx;
  const residuos = ys.map((y, i) => y - (my + pendiente * (xs[i] - mx)));
  return { pendiente, sigma: Math.sqrt(residuos.reduce((a, r) => a + r * r, 0) / n) };
}

/**
 * Proyección amortiguada: la tendencia lineal se atenúa exponencialmente para no extrapolar
 * de forma irreal, con un cono de incertidumbre (≈95 %) que se ensancha con el horizonte.
 */
export function generarProyeccion(
  puntos: readonly PuntoXY[],
  horizonteMs: number,
  ruidoMin: number,
  noNegativo: boolean,
): Proyeccion | null {
  if (puntos.length < 8) return null;
  const base = puntos.slice(-MUESTRAS_REGRESION);
  const { pendiente, sigma } = ajustarTendencia(base);
  const sigmaEfectivo = Math.max(sigma, ruidoMin);
  const ultimo = puntos[puntos.length - 1];
  const horizonteMin = horizonteMs / 60_000;
  const tau = horizonteMin / 2;

  const central: PuntoXY[] = [ultimo];
  const inferior: PuntoXY[] = [ultimo];
  const ancho: PuntoXY[] = [[ultimo[0], 0]];
  const extremos: number[] = [];
  for (let j = 1; j <= PASOS_PROYECCION; j++) {
    const hMin = (j / PASOS_PROYECCION) * horizonteMin;
    const valor = ultimo[1] + pendiente * tau * (1 - Math.exp(-hMin / tau));
    const margen = 1.96 * sigmaEfectivo * Math.sqrt(1 + j / 4);
    const lo = noNegativo ? Math.max(0, valor - margen) : valor - margen;
    const ts = ultimo[0] + (j / PASOS_PROYECCION) * horizonteMs;
    central.push([ts, valor]);
    inferior.push([ts, lo]);
    ancho.push([ts, valor + margen - lo]);
    extremos.push(lo, valor + margen);
  }
  return { central, inferior, ancho, extremos };
}

export interface ParametrosIA {
  puntos: readonly PuntoXY[];
  anomalias: readonly PuntoXY[];
  capas: CapasGrafico;
  horizonteMs: number;
  /** Ruido mínimo tolerable (en unidades del sensor) para no sobre-ajustar bandas en señales planas. */
  ruidoMin: number;
  noNegativo: boolean;
}

/** Resultado de las capas IA: series de ECharts + valores extremos para el eje Y. */
export interface CapasIA {
  series: SeriesOption[];
  extremos: number[];
}

function serieBandaMAD(banda: BandaIA): SeriesOption[] {
  const sup: PuntoXY[] = banda.inferior.map((p, i) => [
    p[0],
    +(p[1] + (banda.ancho[i] ? banda.ancho[i][1] : 0)).toFixed(2),
  ]);
  return [
    {
      id: 'banda-ia-sup',
      name: 'Límite superior de control',
      type: 'line',
      data: sup,
      showSymbol: false,
      silent: true,
      animation: false,
      lineStyle: { width: 1, type: 'dashed', color: 'rgba(148, 163, 184, 0.35)' },
      z: 2,
    },
    {
      id: 'banda-ia-inf',
      name: 'Límite inferior de control',
      type: 'line',
      data: banda.inferior,
      showSymbol: false,
      silent: true,
      animation: false,
      lineStyle: { width: 1, type: 'dashed', color: 'rgba(148, 163, 184, 0.35)' },
      z: 2,
    },
  ];
}

function serieAnomalias(anomalias: readonly PuntoXY[]): SeriesOption {
  const base = { id: 'anomalias', name: 'Lectura fuera de rango', data: anomalias.map((p) => [...p]), z: 6 };
  if (anomalias.length > ANOMALIAS_MAX_EFECTO) {
    return { ...base, type: 'scatter', symbolSize: 8, itemStyle: { color: '#ef4444' } };
  }
  return {
    ...base,
    type: 'effectScatter',
    symbolSize: 10,
    itemStyle: { color: '#ef4444' },
    rippleEffect: { brushType: 'stroke', scale: 2.5 },
  };
}

export function construirCapasIA(p: ParametrosIA): CapasIA {
  const series: SeriesOption[] = [];
  const extremos: number[] = [];
  const analitica = reducirBuckets(p.puntos, MAX_PUNTOS_ANALITICA);

  if (p.anomalias.length > 0) series.push(serieAnomalias(p.anomalias));

  if (p.capas.bandaIA && analitica.length > 8) {
    const banda = calcularBandaMAD(analitica, p.ruidoMin);
    series.push(...serieBandaMAD(banda));
    extremos.push(...banda.extremos);
  }

  if (p.capas.sma) {
    series.push({
      id: 'sma', name: 'Media móvil (10)', type: 'line', data: calcularSMA(analitica, 10),
      showSymbol: false, smooth: true, z: 3, lineStyle: { width: 1.5, color: 'rgba(226, 232, 240, 0.75)' },
    });
  }

  if (p.capas.proyeccion) {
    const proy = generarProyeccion(analitica, p.horizonteMs, p.ruidoMin, p.noNegativo);
    if (proy) {
      series.push({
        id: 'proyeccion', name: 'Tendencia', type: 'line', data: proy.central, showSymbol: false, z: 4,
        lineStyle: { width: 2, type: 'dashed', color: '#818cf8' },
      });
      extremos.push(...proy.extremos);
    }
  }
  return { series, extremos };
}

/** Ruido mínimo razonable derivado de la escala del sensor (0.2 % del rango o de la magnitud actual). */
export function ruidoMinimo(puntos: readonly PuntoXY[], rangoSensor: number): number {
  const est = calcularEstadisticas(puntos);
  return Math.max(rangoSensor * 0.002, Math.abs(est.promedio) * 0.005, 1e-6);
}
