/**
 * Ventanas de análisis temporal de planta.
 * Sustituyen a los antiguos botones de segundos (10s/30s/1m): en un proceso de
 * tratamiento de agua la tendencia se evalúa en minutos y horas, no en segundos.
 */
export type VentanaTemporal = '5m' | '15m' | '1h' | '8h' | '24h';

export interface ConfigVentana {
  readonly id: VentanaTemporal;
  readonly etiqueta: string;
  readonly descripcion: string;
  readonly duracionMs: number;
  /** Horizonte máximo de proyección IA para esta ventana. */
  readonly horizonteMs: number;
}

const MIN = 60_000;
const HORA = 60 * MIN;

export const VENTANAS: readonly ConfigVentana[] = [
  { id: '5m', etiqueta: '5 min', descripcion: 'Transitorios en tiempo real (alta resolución)', duracionMs: 5 * MIN, horizonteMs: 2 * MIN },
  { id: '15m', etiqueta: '15 min', descripcion: 'En vivo / Operación inmediata', duracionMs: 15 * MIN, horizonteMs: 4 * MIN },
  { id: '1h', etiqueta: '1 H', descripcion: 'Tendencia horaria SCADA', duracionMs: HORA, horizonteMs: 15 * MIN },
  { id: '8h', etiqueta: '8 H', descripcion: 'Turno de guardia / Línea base P95', duracionMs: 8 * HORA, horizonteMs: 30 * MIN },
  { id: '24h', etiqueta: '24 H', descripcion: 'Ciclo diario completo (24 horas)', duracionMs: 24 * HORA, horizonteMs: 30 * MIN },
];

export const VENTANA_POR_DEFECTO: VentanaTemporal = '15m';

export function configVentana(id: VentanaTemporal): ConfigVentana {
  return VENTANAS.find((v) => v.id === id) ?? VENTANAS[0];
}

/** Índice del primer elemento con `ts >= desdeTs` en una serie ordenada ascendentemente (búsqueda binaria). */
export function indiceDesde<T>(serie: readonly T[], desdeTs: number, ts: (item: T) => number): number {
  let lo = 0;
  let hi = serie.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (ts(serie[mid]) < desdeTs) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

