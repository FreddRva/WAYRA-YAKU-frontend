import { DiagnosticoIA, TelemetriaLog } from '../../domains/telemetria/modelos/telemetria.model';
import { TelemetriaPaquete } from '../../domains/sensores/modelos/sensor.model';

/** Fila devuelta por GET /api/telemetry/history. */
export interface HistorialApiRow {
  hora: string | null;
  temperatura: number;
  humedad: number;
  ph: number | null;
  tds: number;
  turbidez: number | null;
  aguaAnalogico: number;
  caudal: number;
  volumen: number | null;
  suelo: number | null;
  presion: number | null;
  aire: number | null;
  sedimento: number | null;
  temp_liquido: number | null;
  is_anomaly?: boolean;
  anomaly_score?: number;
  anomalous_sensors?: string[];
}

/** Respuesta de GET /api/telemetry/latest (vacía si aún no hay registros). */
export interface LatestApiResponse extends Partial<Omit<HistorialApiRow, 'hora' | 'volumen'>> {
  timestamp?: string | null;
  status?: string;
}

/** El backend puede devolver fechas sin zona horaria (SQLite): se interpretan como UTC. */
export function parseHoraApi(raw: string | null | undefined): Date {
  if (!raw) return new Date();
  const tieneZona = /(Z|[+-]\d{2}:?\d{2})$/.test(raw);
  return new Date(tieneZona ? raw : `${raw}Z`);
}

export function mapHistorialApi(rows: readonly HistorialApiRow[]): TelemetriaLog[] {
  return rows.map((h) => ({
    hora: parseHoraApi(h.hora),
    temperatura: h.temperatura,
    humedad: h.humedad,
    ph: h.ph ?? 0,
    suelo: h.suelo ?? 0,
    presion: h.presion ?? 0,
    aire: h.aire ?? 0,
    tds: h.tds,
    turbidez: h.turbidez ?? 0,
    sedimento: h.sedimento ?? 0,
    temp_liquido: h.temp_liquido ?? 0,
    aguaAnalogico: h.aguaAnalogico,
    caudal: h.caudal,
    volumenLitros: h.volumen ?? 0,
    estado: h.is_anomaly ? 'anomalia' : 'normal',
    anomalousSensors: h.anomalous_sensors ?? [],
    anomalyScore: h.anomaly_score ?? 0,
  }));
}

export function mapDiagnostico(res: LatestApiResponse): DiagnosticoIA {
  return {
    is_anomaly: res.is_anomaly ?? false,
    anomaly_score: res.anomaly_score ?? 0,
    status: res.status ?? 'normal',
    anomalous_sensors: res.anomalous_sensors ?? [],
  };
}

/** Convierte la respuesta de /latest en el paquete normalizado del dominio. */
export function mapLatestToPaquete(res: LatestApiResponse, hora: Date, volumenLitros: number): TelemetriaPaquete {
  return {
    timestamp: hora,
    temperatura: res.temperatura ?? 0,
    humedad: res.humedad ?? 0,
    ph: res.ph ?? 0,
    suelo: res.suelo ?? 0,
    presion: res.presion ?? 0,
    aire: res.aire ?? 0,
    tds: res.tds ?? 0,
    turbidez: res.turbidez ?? 0,
    sedimento: res.sedimento ?? 0,
    temp_liquido: res.temp_liquido ?? 0,
    aguaAnalogico: res.aguaAnalogico ?? 0,
    caudalLMin: res.caudal ?? 0,
    volumenLitros,
  };
}

export function paqueteToLog(pkg: TelemetriaPaquete, diag: DiagnosticoIA): TelemetriaLog {
  return {
    hora: pkg.timestamp,
    temperatura: pkg.temperatura,
    humedad: pkg.humedad,
    ph: pkg.ph,
    suelo: pkg.suelo,
    presion: pkg.presion,
    aire: pkg.aire,
    tds: pkg.tds,
    turbidez: pkg.turbidez,
    sedimento: pkg.sedimento,
    temp_liquido: pkg.temp_liquido,
    aguaAnalogico: pkg.aguaAnalogico,
    caudal: pkg.caudalLMin,
    volumenLitros: pkg.volumenLitros,
    estado: diag.is_anomaly ? 'anomalia' : 'normal',
    anomalousSensors: diag.anomalous_sensors,
    anomalyScore: diag.anomaly_score,
  };
}
