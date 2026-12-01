import { TelemetriaLog } from '../../domains/telemetria/modelos/telemetria.model';
import { SaludRed } from '../../domains/telemetria/modelos/telemetria.model';
import { SensorData } from '../../domains/sensores/modelos/sensor.model';
import { EvaluacionNorma, evaluarNorma } from '../../domains/sensores/utilidades/norma-eca';
import { campoBackend, mapLogField } from '../../domains/sensores/componentes/grafico-sensor/grafico-datos.utils';
import { indiceDesde } from './ventana-temporal';

export type RangoExportacion = '1h' | '8h' | '24h';

export const RANGOS_EXPORTACION: ReadonlyArray<{ id: RangoExportacion; etiqueta: string; titulo: string; duracionMs: number }> = [
  { id: '1h', etiqueta: '1 H', titulo: 'Última hora', duracionMs: 3_600_000 },
  { id: '8h', etiqueta: '8 H', titulo: 'Turno (8 horas)', duracionMs: 8 * 3_600_000 },
  { id: '24h', etiqueta: '24 H', titulo: 'Últimas 24 horas', duracionMs: 24 * 3_600_000 },
];

export interface FilaSensorReporte {
  id: string;
  nombre: string;
  unidad: string;
  actual: number;
  minimo: number;
  promedio: number;
  maximo: number;
  anomalias: number;
  norma: EvaluacionNorma;
}

export interface ResumenReporte {
  generadoEn: Date;
  rango: RangoExportacion;
  tituloRango: string;
  desde: Date | null;
  hasta: Date | null;
  muestras: number;
  anomalias: number;
  sensores: FilaSensorReporte[];
  usuario: string;
  red: SaludRed;
  diagnostico: string;
}

/** Muestras del rango pedido, tomando como referencia el último dato recibido. */
export function filtrarPorRango(serie: readonly TelemetriaLog[], rango: RangoExportacion): TelemetriaLog[] {
  if (serie.length === 0) return [];
  const duracion = RANGOS_EXPORTACION.find((r) => r.id === rango)?.duracionMs ?? 0;
  const fin = serie[serie.length - 1].hora.getTime();
  return serie.slice(indiceDesde(serie, fin - duracion, (l) => l.hora.getTime()));
}

function resumirSensor(sensor: SensorData, logs: readonly TelemetriaLog[]): FilaSensorReporte {
  const valores = logs.map((l) => mapLogField(sensor.id, l));
  const actual = valores[valores.length - 1] ?? sensor.valor;
  const campo = campoBackend(sensor.id);
  return {
    id: sensor.id,
    nombre: sensor.nombre,
    unidad: sensor.unidad,
    actual,
    minimo: valores.length ? Math.min(...valores) : 0,
    promedio: valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : 0,
    maximo: valores.length ? Math.max(...valores) : 0,
    anomalias: logs.filter((l) => l.anomalousSensors?.includes(campo)).length,
    norma: evaluarNorma(sensor.id, actual),
  };
}

/** Redacta el diagnóstico ejecutivo a partir de los datos (determinista, sin texto inventado). */
export function redactarDiagnostico(muestras: number, anomalias: number, sensores: readonly FilaSensorReporte[]): string {
  if (muestras === 0) return 'No hay muestras registradas en el periodo seleccionado.';
  const pct = ((anomalias / muestras) * 100).toFixed(1);
  const afectados = [...sensores].filter((s) => s.anomalias > 0).sort((a, b) => b.anomalias - a.anomalias).slice(0, 3);
  const fueraNorma = sensores.filter((s) => s.norma === 'excede');
  const partes = [`Se analizaron ${muestras} muestras; se registraron ${anomalias} (${pct} %) lecturas fuera de rango.`];
  if (afectados.length) partes.push(`Sensores con más eventos: ${afectados.map((s) => `${s.nombre} (${s.anomalias})`).join(', ')}.`);
  partes.push(
    fueraNorma.length
      ? `Parámetros fuera de norma en la última lectura: ${fueraNorma.map((s) => s.nombre).join(', ')}.`
      : 'Los parámetros con norma de referencia (pH, turbidez, TDS) cumplen en la última lectura.',
  );
  return partes.join(' ');
}

export function construirResumen(
  serie: readonly TelemetriaLog[],
  sensores: readonly SensorData[],
  rango: RangoExportacion,
  usuario: string,
  red: SaludRed,
): ResumenReporte {
  const logs = filtrarPorRango(serie, rango);
  const filas = sensores.map((s) => resumirSensor(s, logs));
  const anomalias = logs.filter((l) => l.estado === 'anomalia').length;
  return {
    generadoEn: new Date(),
    rango,
    tituloRango: RANGOS_EXPORTACION.find((r) => r.id === rango)?.titulo ?? rango,
    desde: logs[0]?.hora ?? null,
    hasta: logs[logs.length - 1]?.hora ?? null,
    muestras: logs.length,
    anomalias,
    sensores: filas,
    usuario,
    red,
    diagnostico: redactarDiagnostico(logs.length, anomalias, filas),
  };
}

