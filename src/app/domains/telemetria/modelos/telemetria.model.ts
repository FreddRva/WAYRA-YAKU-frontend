import { EstadoSensor } from '../../sensores/modelos/sensor.model';

/** Muestra de telemetría consolidada (12 variables + diagnóstico IA). */
export interface TelemetriaLog {
  hora: Date;
  temperatura: number;
  humedad: number;
  ph: number;
  suelo: number;
  presion: number;
  aire: number;
  tds: number;
  turbidez: number;
  sedimento: number;
  temp_liquido: number;
  aguaAnalogico: number;
  caudal: number;
  volumenLitros: number;
  estado: EstadoSensor;
  anomalousSensors?: string[];
  anomalyScore?: number;
}

/** Diagnóstico del motor IA (Isolation Forest + MAD) devuelto por /api/telemetry/latest. */
export interface DiagnosticoIA {
  is_anomaly: boolean;
  anomaly_score: number;
  status: string;
  anomalous_sensors: string[];
}

export type EstadoRed = 'online' | 'degradado' | 'offline' | 'conectando';

/** Salud del enlace plataforma ↔ backend. */
export interface SaludRed {
  estado: EstadoRed;
  /** Latencia HTTP real (ida y vuelta) de la última consulta; null si aún no hay medición. */
  latenciaMs: number | null;
  /** Segundos transcurridos desde el último paquete nuevo recibido. */
  segundosSinDatos: number | null;
}

/** Filtros rápidos de la bitácora de telemetría. */
export type FiltroSeveridad = 'todos' | 'anomalias';
