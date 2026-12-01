import { TelemetriaLog } from '../../domains/telemetria/modelos/telemetria.model';
import { indiceDesde } from './ventana-temporal';

type CampoRemocion = 'turbidez' | 'tds';

export interface EficienciaRemocion {
  id: CampoRemocion;
  etiqueta: string;
  unidad: string;
  /** Porcentaje de remoción (0–100) respecto a la línea base del turno. */
  porcentaje: number;
  actual: number;
  referencia: number;
}

/** Ventana usada para estimar la carga "cruda" del turno (percentil 95). */
const VENTANA_REFERENCIA_MS = 8 * 60 * 60 * 1000;
const MIN_MUESTRAS = 12;

const CAMPOS: ReadonlyArray<{ id: CampoRemocion; etiqueta: string; unidad: string }> = [
  { id: 'turbidez', etiqueta: 'Remoción de Turbidez', unidad: 'NTU' },
  { id: 'tds', etiqueta: 'Remoción de TDS', unidad: 'ppm' },
];

export function percentil(valores: readonly number[], p: number): number {
  if (valores.length === 0) return 0;
  const ordenados = [...valores].sort((a, b) => a - b);
  const idx = Math.min(ordenados.length - 1, Math.max(0, Math.round((p / 100) * (ordenados.length - 1))));
  return ordenados[idx];
}

/**
 * Eficiencia estimada de remoción: compara el valor actual contra el P95 del turno
 * (proxy de la carga de agua cruda cuando no existe un sensor de entrada dedicado).
 */
export function calcularEficiencias(serie: readonly TelemetriaLog[], ahoraTs: number): EficienciaRemocion[] {
  const inicio = indiceDesde(serie, ahoraTs - VENTANA_REFERENCIA_MS, (l) => l.hora.getTime());
  const ventana = serie.slice(inicio);
  if (ventana.length < MIN_MUESTRAS) return [];

  const resultado: EficienciaRemocion[] = [];
  for (const campo of CAMPOS) {
    const valores = ventana.map((l) => l[campo.id]).filter((v) => v > 0);
    const referencia = percentil(valores, 95);
    const actual = ventana[ventana.length - 1][campo.id];
    if (referencia <= 0) continue;
    const porcentaje = Math.min(100, Math.max(0, ((referencia - actual) / referencia) * 100));
    resultado.push({ ...campo, porcentaje, actual, referencia });
  }
  return resultado;
}

