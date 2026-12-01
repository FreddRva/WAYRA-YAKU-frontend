import { TelemetriaLog } from '../../../telemetria/modelos/telemetria.model';
import { indiceDesde } from '../../../../core/estado/ventana-temporal';
import { Estadisticas, PuntoXY } from './grafico.types';

/** El backend nombra distinto al sensor de agua ('agua' en la UI, 'aguaAnalogico' en la API). */
export function campoBackend(sensorId: string): string {
  return sensorId === 'agua' ? 'aguaAnalogico' : sensorId;
}

export function mapLogField(sensorId: string, log: TelemetriaLog): number {
  switch (sensorId) {
    case 'temperatura': return log.temperatura;
    case 'humedad': return log.humedad;
    case 'ph': return log.ph;
    case 'suelo': return log.suelo;
    case 'presion': return log.presion;
    case 'aire': return log.aire;
    case 'tds': return log.tds;
    case 'turbidez': return log.turbidez;
    case 'sedimento': return log.sedimento;
    case 'temp_liquido': return log.temp_liquido;
    case 'agua': return log.aguaAnalogico;
    case 'caudal': return log.caudal;
    case 'volumen': return log.volumenLitros;
    default: return 0;
  }
}

/** Muestras de un sensor desde `desdeTs`. La serie llega ordenada, por lo que el corte es O(log n). */
export function extraerPuntos(serie: readonly TelemetriaLog[], sensorId: string, desdeTs: number): PuntoXY[] {
  const inicio = indiceDesde(serie, desdeTs, (l) => l.hora.getTime());
  const puntos: PuntoXY[] = [];
  for (let i = inicio; i < serie.length; i++) {
    puntos.push([serie[i].hora.getTime(), mapLogField(sensorId, serie[i])]);
  }
  return puntos;
}

export function extraerAnomalias(serie: readonly TelemetriaLog[], sensorId: string, desdeTs: number): PuntoXY[] {
  const campo = campoBackend(sensorId);
  const inicio = indiceDesde(serie, desdeTs, (l) => l.hora.getTime());
  const anomalias: PuntoXY[] = [];
  for (let i = inicio; i < serie.length; i++) {
    if (serie[i].anomalousSensors?.includes(campo)) {
      anomalias.push([serie[i].hora.getTime(), mapLogField(sensorId, serie[i])]);
    }
  }
  return anomalias;
}

/** Promedia por bloques para que las capas analíticas no procesen decenas de miles de puntos. */
export function reducirBuckets(puntos: readonly PuntoXY[], maxPuntos: number): PuntoXY[] {
  if (puntos.length <= maxPuntos) return puntos.slice() as PuntoXY[];
  const tam = Math.ceil(puntos.length / maxPuntos);
  const salida: PuntoXY[] = [];
  for (let i = 0; i < puntos.length; i += tam) {
    const bloque = puntos.slice(i, i + tam);
    const ts = bloque.reduce((a, p) => a + p[0], 0) / bloque.length;
    const v = bloque.reduce((a, p) => a + p[1], 0) / bloque.length;
    salida.push([ts, v]);
  }
  return salida;
}

export function mediana(valores: readonly number[]): number {
  if (valores.length === 0) return 0;
  const ord = [...valores].sort((a, b) => a - b);
  const mid = ord.length >> 1;
  return ord.length % 2 ? ord[mid] : (ord[mid - 1] + ord[mid]) / 2;
}

export function calcularEstadisticas(puntos: readonly PuntoXY[]): Estadisticas {
  if (puntos.length === 0) return { n: 0, min: 0, max: 0, promedio: 0, desviacion: 0 };
  const valores = puntos.map((p) => p[1]);
  const promedio = valores.reduce((a, b) => a + b, 0) / valores.length;
  const varianza = valores.reduce((a, v) => a + (v - promedio) ** 2, 0) / valores.length;
  return {
    n: valores.length,
    min: Math.min(...valores),
    max: Math.max(...valores),
    promedio,
    desviacion: Math.sqrt(varianza),
  };
}

export function formatearValor(v: number): string {
  const abs = Math.abs(v);
  return v.toFixed(abs >= 1000 ? 0 : abs >= 100 ? 1 : 2);
}

