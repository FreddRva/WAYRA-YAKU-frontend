import { SensorData } from '../../modelos/sensor.model';
import { ConfigVentana } from '../../../../core/estado/ventana-temporal';

/** Par [timestamp ms, valor]. */
export type PuntoXY = [number, number];

export type CapaGrafico = 'norma' | 'bandaIA' | 'proyeccion' | 'sma';
export type CapasGrafico = Readonly<Record<CapaGrafico, boolean>>;

export const CAPAS_INICIALES: CapasGrafico = { norma: true, bandaIA: false, proyeccion: false, sma: false };

/** Datos ya recortados a la ventana visible, listos para dibujar. */
export interface DatosGrafico {
  principal: PuntoXY[];
  comparado: PuntoXY[];
  /** Puntos donde el motor IA marcó este sensor como anómalo. */
  anomalias: PuntoXY[];
  anomaliasTs: ReadonlySet<number>;
}

export interface ContextoGrafico {
  sensor: SensorData;
  comparado: SensorData | null;
  ventana: ConfigVentana;
  capas: CapasGrafico;
  /** Si es true la vista sigue al último dato (modo en vivo). */
  seguirVivo: boolean;
  /** Métrica de eficiencia de remoción vs. P95 del turno (para turbidez, TDS, etc.) */
  eficiencia?: {
    porcentaje: number;
    p95Referencia: number;
    etiqueta: string;
  } | null;
}

export interface Estadisticas {
  n: number;
  min: number;
  max: number;
  promedio: number;
  desviacion: number;
}

