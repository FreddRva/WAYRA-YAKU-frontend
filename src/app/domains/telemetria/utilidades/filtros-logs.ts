import { FiltroSeveridad, TelemetriaLog } from '../modelos/telemetria.model';
import { campoBackend } from '../../sensores/componentes/grafico-sensor/grafico-datos.utils';

/** Filas máximas dibujadas en el DOM, aunque el filtro encuentre más coincidencias. */
export const FILAS_VISIBLES = 100;

/**
 * Filtra en memoria por severidad y por sensor.
 * Con un sensor elegido solo se listan las muestras donde la IA lo marcó como anómalo.
 */
export function filtrarLogs(
  logs: readonly TelemetriaLog[],
  severidad: FiltroSeveridad,
  sensorId: string,
): TelemetriaLog[] {
  const campo = campoBackend(sensorId);
  return logs.filter((l) => {
    if (sensorId !== 'todos') return l.anomalousSensors?.includes(campo) === true;
    return severidad === 'todos' || l.estado === 'anomalia';
  });
}

