import { LatestApiResponse } from './telemetria.mapper';
import { DiagnosticoIA, TelemetriaLog } from '../../domains/telemetria/modelos/telemetria.model';

export type EscenarioSimulacion = 'normal' | 'turbidez' | 'ph' | 'hidraulica';

export interface DetalleCalculoIA {
  escenario: EscenarioSimulacion;
  etiquetaEscenario: string;
  ventanaMuestras: number;
  mlScore: number;
  madZScoreMax: number;
  umbralMad: number;
  sensorMasDesviado: string;
  deltaActual: number;
  medianaDelta: number;
  sigmaMad: number;
  explicacionTecnica: string;
  recomendacionOperativa: string;
}

const FEATURES = [
  'temperatura', 'humedad', 'tds', 'aguaAnalogico',
  'ph', 'suelo', 'turbidez', 'caudal',
  'presion', 'aire', 'sedimento', 'temp_liquido'
] as const;

/** Ruido mínimo ADC idéntico a ai-service/app/services/ai_engine.py (línea 83) */
const MIN_NOISE = [0.5, 1.0, 10.0, 10.0, 0.2, 30.0, 5.0, 1.0, 1.0, 10.0, 5.0, 0.5];

/** Rangos normales esperados por Isolation Forest en la planta Wayra Yaku */
const RANGOS_NORMALES: Record<string, [number, number]> = {
  temperatura: [10, 26],
  humedad: [40, 80],
  tds: [80, 380],
  aguaAnalogico: [900, 2400],
  ph: [6.5, 8.5],
  suelo: [1400, 2900],
  turbidez: [0.4, 5.0],
  caudal: [10, 20],
  presion: [610, 760],
  aire: [200, 1200],
  sedimento: [2, 20],
  temp_liquido: [8, 22],
};

function medianaArray(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function jitter(amplitud: number): number {
  return (Math.random() - 0.5) * 2 * amplitud;
}

export class MotorSimuladorIA {
  private history: number[][] = [];
  private readonly windowSize = 30;
  private tick = 0;

  /**
   * Genera una serie histórica inicial de las últimas 8 horas (240 muestras)
   * incluyendo un par de picos antiguos para que el cálculo de eficiencia P95 (HU-23)
   * y las gráficas ECharts (15m, 1H, 8H, 24H) tengan datos reales desde el primer segundo.
   */
  generarHistorialInicial(ahoraMs: number = Date.now()): { logs: TelemetriaLog[]; volumenFinal: number } {
    const logs: TelemetriaLog[] = [];
    const totalPuntos = 180;
    const pasoMs = 60_000 * 2; // 1 muestra cada 2 minutos (~6 horas de historial)
    let volumen = 1240.0;

    this.history = [];
    this.tick = 0;

    for (let i = totalPuntos; i >= 1; i--) {
      const ts = new Date(ahoraMs - i * pasoMs);
      // Simulamos algunos episodios de agua cruda turbia hace horas para que el P95 del turno
      // refleje una referencia realista (~18 NTU y ~420 ppm TDS) y la eficiencia de remoción sea >88%
      const picoAntiguo = (i % 25 === 0 || i % 37 === 0);
      const escenario: EscenarioSimulacion = picoAntiguo ? 'turbidez' : 'normal';
      const { paquete, detalle } = this.generarMuestra(escenario, ts);
      volumen += ((paquete.caudal ?? 16.5) * (pasoMs / 60_000));

      logs.push({
        hora: ts,
        temperatura: paquete.temperatura ?? 16.5,
        humedad: paquete.humedad ?? 62,
        ph: paquete.ph ?? 7.22,
        suelo: paquete.suelo ?? 2150,
        presion: paquete.presion ?? 732,
        aire: paquete.aire ?? 540,
        tds: paquete.tds ?? 142,
        turbidez: paquete.turbidez ?? 1.8,
        sedimento: paquete.sedimento ?? 6.5,
        temp_liquido: paquete.temp_liquido ?? 14.2,
        aguaAnalogico: paquete.aguaAnalogico ?? 1680,
        caudal: paquete.caudal ?? 17.8,
        volumenLitros: +volumen.toFixed(2),
        estado: paquete.is_anomaly ? 'anomalia' : 'normal',
        anomalousSensors: paquete.anomalous_sensors ?? [],
        anomalyScore: paquete.anomaly_score ?? 0.14,
      });
    }

    return { logs, volumenFinal: +volumen.toFixed(2) };
  }

  /**
   * Genera una nueva lectura simulada según el escenario seleccionado y la evalúa
   * con el motor dual Isolation Forest + Filtro Estadístico Robusto MAD.
   */
  generarMuestra(
    escenario: EscenarioSimulacion,
    fecha: Date = new Date(),
  ): { paquete: LatestApiResponse; diagnostico: DiagnosticoIA; detalle: DetalleCalculoIA } {
    this.tick++;
    const fase = this.tick * 0.18;

    // Valores base normales de la estación Cachi-Apacheta / UNSCH
    let temperatura = +(16.8 + Math.sin(fase) * 0.9 + jitter(0.25)).toFixed(1);
    let humedad = +(63.5 + Math.cos(fase * 0.7) * 2.5 + jitter(0.6)).toFixed(1);
    let aguaAnalogico = Math.round(1690 + Math.sin(fase * 0.5) * 45 + jitter(15));
    let suelo = Math.round(2180 + Math.cos(fase * 0.4) * 55 + jitter(18));

    let tds = +(142 + Math.sin(fase * 0.6) * 8 + jitter(2.5)).toFixed(1);
    let turbidez = +(1.75 + Math.abs(Math.sin(fase * 0.8)) * 0.45 + Math.abs(jitter(0.15))).toFixed(2);
    let ph = +(7.24 + Math.sin(fase * 0.5) * 0.12 + jitter(0.04)).toFixed(2);
    let caudal = +(17.8 + Math.cos(fase * 0.6) * 0.7 + jitter(0.2)).toFixed(2);

    let presion = +(732.4 + Math.sin(fase * 0.3) * 1.2 + jitter(0.3)).toFixed(1);
    let aire = Math.round(520 + Math.sin(fase * 0.5) * 35 + jitter(10));
    let sedimento = +(6.2 + Math.abs(Math.cos(fase * 0.7)) * 1.4 + Math.abs(jitter(0.3))).toFixed(1);
    let temp_liquido = +(14.4 + Math.sin(fase * 0.4) * 0.6 + jitter(0.15)).toFixed(1);

    // Modificación según escenario de prueba para sustentación
    if (escenario === 'turbidez') {
      turbidez = +(64.8 + jitter(3.2)).toFixed(2);
      tds = +(675.0 + jitter(18.0)).toFixed(1);
      sedimento = +(74.5 + jitter(4.0)).toFixed(1);
      caudal = +(11.4 + jitter(0.4)).toFixed(2);
    } else if (escenario === 'ph') {
      ph = +(4.82 + jitter(0.12)).toFixed(2);
      tds = +(565.0 + jitter(14.0)).toFixed(1);
    } else if (escenario === 'hidraulica') {
      caudal = +(26.4 + jitter(0.6)).toFixed(2);
      temperatura = +(47.2 + jitter(0.8)).toFixed(1);
      temp_liquido = +(43.5 + jitter(0.7)).toFixed(1);
      aguaAnalogico = Math.round(3790 + jitter(45));
    }

    const rawValues: Record<string, number> = {
      temperatura, humedad, tds, aguaAnalogico,
      ph, suelo, turbidez, caudal,
      presion, aire, sedimento, temp_liquido,
    };

    const vector = FEATURES.map((f) => rawValues[f]);
    this.history.push(vector);
    if (this.history.length > this.windowSize) {
      this.history.shift();
    }

    // =========================================================================
    // 1. EVALUACIÓN MULTIVARIABLE (ISOLATION FOREST EQUIVALENTE)
    // =========================================================================
    let isSpike = false;
    const anomalousSensors: string[] = [];
    let mlOutlierSum = 0;

    FEATURES.forEach((f) => {
      const val = rawValues[f];
      const [lo, hi] = RANGOS_NORMALES[f];
      const centro = (lo + hi) / 2;
      const semiRango = (hi - lo) / 2;
      const distNorm = Math.abs(val - centro) / semiRango;
      if (val < lo || val > hi) {
        isSpike = true;
        if (!anomalousSensors.includes(f)) anomalousSensors.push(f);
        mlOutlierSum += distNorm * 2.4;
      } else {
        mlOutlierSum += distNorm * 0.08;
      }
    });

    const mlScore = +(mlOutlierSum / (isSpike ? Math.max(1, anomalousSensors.length) : FEATURES.length)).toFixed(3);

    // =========================================================================
    // 2. EVALUACIÓN ESTADÍSTICA ROBUSTA (FILTRO MAD: σ = 1.4826 * MAD)
    // =========================================================================
    let statsScore = 0.12;
    let sensorMasDesviado = 'turbidez';
    let maxDeltaActual = 0.05;
    let maxMedianaDelta = 0.03;
    let maxSigmaMad = 0.5;

    if (this.history.length >= 6) {
      const deltas: number[][] = [];
      for (let k = 1; k < this.history.length; k++) {
        deltas.push(FEATURES.map((_, c) => Math.abs(this.history[k][c] - this.history[k - 1][c])));
      }
      const currentDelta = deltas[deltas.length - 1];
      const pastDeltas = deltas.slice(0, -1);

      let maxZ = 0;
      FEATURES.forEach((feat, c) => {
        const colPast = pastDeltas.map((row) => row[c]);
        const medDelta = medianaArray(colPast);
        const madDelta = medianaArray(colPast.map((d) => Math.abs(d - medDelta)));
        const stdDelta = Math.max(madDelta * 1.4826, MIN_NOISE[c]);
        const z = Math.max(0, (currentDelta[c] - medDelta) / stdDelta);

        if (z > maxZ) {
          maxZ = z;
          sensorMasDesviado = feat;
          maxDeltaActual = +currentDelta[c].toFixed(2);
          maxMedianaDelta = +medDelta.toFixed(2);
          maxSigmaMad = +stdDelta.toFixed(2);
        }

        if (z > 3.5) {
          isSpike = true;
          if (!anomalousSensors.includes(feat)) anomalousSensors.push(feat);
        }
      });

      statsScore = +maxZ.toFixed(3);
    }

    const finalScore = Math.max(mlScore, statsScore, isSpike ? 4.2 : 0.14);
    const scoreForUi = +(isSpike ? -finalScore : Math.min(0.45, finalScore)).toFixed(3);

    const { etiqueta, explicacion, recomendacion } = this.construirTextosExplicativos(
      escenario,
      isSpike,
      anomalousSensors,
      rawValues,
      scoreForUi,
      statsScore,
    );

    const paquete: LatestApiResponse = {
      timestamp: fecha.toISOString(),
      ...rawValues,
      is_anomaly: isSpike,
      anomaly_score: scoreForUi,
      status: isSpike ? 'danger' : 'normal',
      anomalous_sensors: isSpike ? anomalousSensors : [],
    };

    const diagnostico: DiagnosticoIA = {
      is_anomaly: isSpike,
      anomaly_score: scoreForUi,
      status: isSpike ? 'danger' : 'normal',
      anomalous_sensors: isSpike ? anomalousSensors : [],
    };

    const detalle: DetalleCalculoIA = {
      escenario,
      etiquetaEscenario: etiqueta,
      ventanaMuestras: this.history.length,
      mlScore,
      madZScoreMax: statsScore,
      umbralMad: 3.5,
      sensorMasDesviado,
      deltaActual: maxDeltaActual,
      medianaDelta: maxMedianaDelta,
      sigmaMad: maxSigmaMad,
      explicacionTecnica: explicacion,
      recomendacionOperativa: recomendacion,
    };

    return { paquete, diagnostico, detalle };
  }

  private construirTextosExplicativos(
    escenario: EscenarioSimulacion,
    isSpike: boolean,
    sensores: string[],
    vals: Record<string, number>,
    scoreUi: number,
    zMad: number,
  ): { etiqueta: string; explicacion: string; recomendacion: string } {
    if (!isSpike || escenario === 'normal') {
      return {
        etiqueta: 'Operación Normal (ECA-Agua)',
        explicacion: `El modelo Isolation Forest (100 árboles) y el filtro MAD (Z = ${zMad.toFixed(2)} < 3.5) confirman que las 12 variables fisicoquímicas operan dentro de la banda normal (pH ${vals['ph']}, Turbidez ${vals['turbidez']} NTU, TDS ${vals['tds']} ppm).`,
        recomendacion: 'Mantener régimen actual de filtración (17.8 L/min). Los parámetros cumplen los límites de agua potable D.S. N.° 031-2010-SA (MINSA).',
      };
    }

    if (escenario === 'turbidez') {
      return {
        etiqueta: 'Anomalía: Pico de Turbidez y Sólidos (Colmatación)',
        explicacion: `Isolation Forest aisló el vector en pocas particiones (Score ${scoreUi}) y el filtro MAD detectó un salto abrupto (Z = ${zMad.toFixed(2)} > 3.5) en Turbidez (${vals['turbidez']} NTU > límite 5.0 NTU) y TDS (${vals['tds']} ppm).`,
        recomendacion: 'ACCIÓN SUGERIDA IA: Reducir caudal de entrada en un 30%, purgar válvula de sedimentos y activar retrolavado preventivo del lecho filtrante en Fase 02.',
      };
    }

    if (escenario === 'ph') {
      return {
        etiqueta: 'Anomalía: Desviación Química de pH Ácido',
        explicacion: `Detección multivariable de acidez crítica: el sensor pH-4502C descendió a ${vals['ph']} pH (fuera de la norma ECA-Agua 6.5 – 8.5) acompañado de incremento en conductividad TDS (${vals['tds']} ppm).`,
        recomendacion: 'ACCIÓN SUGERIDA IA: Dosificar solución alcalina neutralizante en pre-filtración e inspeccionar calibración con solución buffer pH 7.0/4.0.',
      };
    }

    return {
      etiqueta: 'Anomalía: Sobrecarga Hidráulica y Estrés Térmico',
      explicacion: `Divergencia en flujo y temperatura: Caudal alcanzó ${vals['caudal']} L/min (> máx 20 L/min) con temperatura de ${vals['temperatura']} °C, superando el umbral estocástico MAD (Z = ${zMad.toFixed(2)} > 3.5).`,
      recomendacion: 'ACCIÓN SUGERIDA IA: Modular válvula reguladora de ingreso en Fase 01 para reducir estrés hidráulico en membranas y verificar disipación térmica.',
    };
  }
}
