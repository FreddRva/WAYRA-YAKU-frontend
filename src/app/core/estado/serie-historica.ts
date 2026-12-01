import { TelemetriaLog } from '../../domains/telemetria/modelos/telemetria.model';

/** 24 h de muestras a 1 paquete cada 5 s. Tope del búfer FIFO en memoria. */
export const SERIE_MAX_PUNTOS = 17_280;

/** Filas máximas que alimentan la bitácora (≈ 83 min a 5 s/muestra). */
export const MUESTRAS_TABLA = 1_000;

/** Agrega `item` al final y descarta los más antiguos si se supera `max` (política FIFO). */
export function anexarFIFO<T>(buffer: readonly T[], item: T, max: number = SERIE_MAX_PUNTOS): T[] {
  const next = buffer.length >= max ? buffer.slice(buffer.length - max + 1) : buffer.slice();
  next.push(item);
  return next;
}

/**
 * Combina el historial remoto con las muestras en vivo ya recibidas, sin duplicados
 * ni desorden: del historial solo se conserva lo anterior a la primera muestra viva.
 */
export function fusionarHistorial(
  historial: readonly TelemetriaLog[],
  vivo: readonly TelemetriaLog[],
  max: number = SERIE_MAX_PUNTOS,
): TelemetriaLog[] {
  const corte = vivo.length > 0 ? vivo[0].hora.getTime() : Number.POSITIVE_INFINITY;
  const previo = historial.filter((h) => h.hora.getTime() < corte);
  return [...previo, ...vivo].slice(-max);
}

