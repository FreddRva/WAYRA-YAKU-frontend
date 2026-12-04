import { DiagnosticoIA, TelemetriaLog } from '../../domains/telemetria/modelos/telemetria.model';

export type NivelAlertaOperativa = 'optimo' | 'preventivo' | 'critico';
export type CodigoFase = 'FASE 01' | 'FASE 02' | 'FASE 03';

export interface MetricaFase {
  etiqueta: string;
  valor: string;
  detalle?: string;
  nivel: NivelAlertaOperativa;
}

export interface EvaluacionFase {
  codigo: CodigoFase;
  nombre: string;
  nivel: NivelAlertaOperativa;
  estadoTexto: string;
  resumen: string;
  metricas: MetricaFase[];
}

export interface RecomendacionOperativa {
  id: string;
  fase: CodigoFase | 'PLANTA';
  nivel: NivelAlertaOperativa;
  horizonte: string;
  titulo: string;
  detalle: string;
}

export interface PronosticoOperativo {
  estadoGeneral: NivelAlertaOperativa;
  etiquetaGeneral: string;
  resumenEjecutivo: string;
  fases: EvaluacionFase[];
  recomendaciones: RecomendacionOperativa[];
  sensoresEvaluados: number;
  sensoresEnAlerta: number;
  actualizadoEn: Date;
}

const META_SENSOR: Record<string, { nombre: string; fase: CodigoFase; accion: string }> = {
  temperatura: { nombre: 'Temperatura Ambiente', fase: 'FASE 01', accion: 'Verificar exposición térmica de tuberías de ingreso y sensor DHT22.' },
  humedad: { nombre: 'Humedad Relativa', fase: 'FASE 01', accion: 'Inspeccionar sellado del gabinete eléctrico y ventilación de captación.' },
  aguaAnalogico: { nombre: 'Nivel / Lluvia Bofedal', fase: 'FASE 01', accion: 'Vigilar crecida en captación y anticipar arrastre de sedimentos.' },
  suelo: { nombre: 'Humedad Suelo Bofedal', fase: 'FASE 01', accion: 'Comprobar saturación del terreno y estabilidad del canal de ingreso.' },
  tds: { nombre: 'Pureza del Agua (TDS)', fase: 'FASE 02', accion: 'Revisar saturación de membranas y contrastar conductividad.' },
  turbidez: { nombre: 'Nivel de Turbidez', fase: 'FASE 02', accion: 'Evaluar retrolavado del lecho filtrante y limpieza óptica de la sonda.' },
  ph: { nombre: 'Nivel de pH', fase: 'FASE 02', accion: 'Ajustar neutralización y verificar electrodo con solución buffer pH 7/4.' },
  caudal: { nombre: 'Caudal de Flujo', fase: 'FASE 02', accion: 'Inspeccionar válvula reguladora, rotor YF-S201 y posible colmatación.' },
  presion: { nombre: 'Presión Atmosférica', fase: 'FASE 03', accion: 'Vigilar frente barométrico (ráfagas o enfriamiento) en zona de salida.' },
  aire: { nombre: 'Intensidad Luz Solar UV', fase: 'FASE 03', accion: 'Verificar cobertura de reservorio y protección UV en tuberías externas.' },
  sedimento: { nombre: 'Calidad de Aire / Sedimento', fase: 'FASE 03', accion: 'Revisar ventilación de caseta y limpieza del entorno de almacenamiento.' },
  temp_liquido: { nombre: 'Temperatura Líquido', fase: 'FASE 03', accion: 'Controlar estabilidad térmica del agua tratada en líneas de distribución.' },
};

/**
 * Calcula la pendiente lineal en unidades/hora sobre una ventana amplia,
 * amortiguada cuando el lapso real es corto (< 15 min) para no amplificar
 * el micro-ruido de muestreo cada 5 s.
 */
function pendientePorHora(
  ventana: readonly TelemetriaLog[],
  selector: (l: TelemetriaLog) => number,
  deltaMinimoReal = 0,
): number {
  if (ventana.length < 6) return 0;
  const t0 = ventana[0].hora.getTime();
  const tFin = ventana[ventana.length - 1].hora.getTime();
  const spanHoras = (tFin - t0) / 3_600_000;
  if (spanHoras < 1 / 60) return 0; // menos de 1 minuto de historia

  const xs = ventana.map((l) => (l.hora.getTime() - t0) / 3_600_000);
  const ys = ventana.map(selector);

  // Comparar media del primer tercio vs último tercio para filtrar picos aislados
  const tercio = Math.max(2, Math.floor(ys.length / 3));
  const inicioProm = ys.slice(0, tercio).reduce((a, b) => a + b, 0) / tercio;
  const finProm = ys.slice(-tercio).reduce((a, b) => a + b, 0) / tercio;
  if (Math.abs(finProm - inicioProm) < deltaMinimoReal) return 0;

  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    sxx += dx * dx;
    sxy += dx * (ys[i] - my);
  }
  if (sxx < 1e-6) return 0;

  const pesoEstabilidad = Math.min(1, spanHoras / 0.25); // 100% peso a partir de 15 min reales
  return (sxy / sxx) * pesoEstabilidad;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function peorNivel(...niveles: NivelAlertaOperativa[]): NivelAlertaOperativa {
  if (niveles.includes('critico')) return 'critico';
  if (niveles.includes('preventivo')) return 'preventivo';
  return 'optimo';
}

function etiquetaFase(nivel: NivelAlertaOperativa): string {
  if (nivel === 'critico') return 'ALERTA';
  if (nivel === 'preventivo') return 'REVISIÓN';
  return 'CONFORME';
}

function describirTendencia(pendienteHora: number, umbralSuave: number, sufijo: string): string {
  if (Math.abs(pendienteHora) < umbralSuave) return 'Estable';
  const signo = pendienteHora > 0 ? '+' : '';
  return `${signo}${pendienteHora.toFixed(1)} ${sufijo}/h`;
}

/**
 * Evalúa integralmente los 12 sensores distribuidos en las 3 Fases de Wayra Yaku
 * (Fase 01 Pre-Filtración, Fase 02 Filtrado Principal, Fase 03 Post-Filtración)
 * y emite directivas de turno priorizadas.
 */
export function calcularPronosticoOperativo(
  serie: readonly TelemetriaLog[],
  diagnostico: DiagnosticoIA | null,
): PronosticoOperativo {
  const ahora = new Date();
  if (serie.length === 0) {
    return {
      estadoGeneral: 'optimo',
      etiquetaGeneral: 'Esperando datos',
      resumenEjecutivo: 'Recopilando lecturas iniciales de los 12 sensores (Fases 01, 02 y 03).',
      fases: [],
      recomendaciones: [],
      sensoresEvaluados: 12,
      sensoresEnAlerta: 0,
      actualizadoEn: ahora,
    };
  }

  const ultimo = serie[serie.length - 1];
  const ventana = serie.slice(-120);
  const anomalos = new Set<string>(diagnostico?.anomalous_sensors ?? ultimo.anomalousSensors ?? []);

  // Pendientes físicas amortiguadas (unidades/hora) con umbral de cambio físico real
  const dTempH = clamp(pendientePorHora(ventana, (l) => l.temperatura, 0.35), -3.0, 3.0);
  const dTempLiqH = clamp(pendientePorHora(ventana, (l) => l.temp_liquido, 0.3), -2.5, 2.5);
  const dPresionH = clamp(pendientePorHora(ventana, (l) => l.presion, 0.35), -3.5, 3.5);
  const dTurbidezH = clamp(pendientePorHora(ventana, (l) => l.turbidez, 0.4), -20, 20);
  const dCaudalH = clamp(pendientePorHora(ventana, (l) => l.caudal, 0.5), -10, 10);

  const horaLocal = ahora.getHours();
  const enfriamientoNocturno = horaLocal >= 20 || horaLocal <= 5 ? -0.6 : 0;
  const tempProyectada2h = +(ultimo.temperatura + dTempH * 1.2 + enfriamientoNocturno).toFixed(1);

  const recomendaciones: RecomendacionOperativa[] = [];
  const sensoresCubiertos = new Set<string>();

  // =========================================================================
  // FASE 01: PRE-FILTRACIÓN Y CAPTACIÓN (temperatura, humedad, agua, suelo)
  // =========================================================================
  const nTemp: NivelAlertaOperativa =
    ultimo.temperatura <= 4.0 || tempProyectada2h <= 2.0 || ultimo.temperatura > 40
      ? 'critico'
      : ultimo.temperatura <= 9.5 || tempProyectada2h <= 6.5 || dTempH <= -1.2 || anomalos.has('temperatura')
        ? 'preventivo'
        : 'optimo';

  const nHum: NivelAlertaOperativa =
    ultimo.humedad > 92 || ultimo.humedad < 18
      ? 'critico'
      : ultimo.humedad > 84 || ultimo.humedad < 28 || anomalos.has('humedad')
        ? 'preventivo'
        : 'optimo';

  const nLluvia: NivelAlertaOperativa =
    ultimo.aguaAnalogico > 3200
      ? 'critico'
      : ultimo.aguaAnalogico > 2500 || anomalos.has('aguaAnalogico')
        ? 'preventivo'
        : 'optimo';

  const nSuelo: NivelAlertaOperativa =
    ultimo.suelo > 3400 || ultimo.suelo < 500
      ? 'critico'
      : ultimo.suelo > 2800 || ultimo.suelo < 900 || anomalos.has('suelo')
        ? 'preventivo'
        : 'optimo';

  const nivelF1 = peorNivel(nTemp, nHum, nLluvia, nSuelo);

  if (nTemp === 'critico') {
    sensoresCubiertos.add('temperatura');
    recomendaciones.push({
      id: 'f1-helada',
      fase: 'FASE 01',
      nivel: 'critico',
      horizonte: '1 – 2 h',
      titulo: 'Activar resguardo térmico por riesgo de congelamiento',
      detalle: `Temperatura en ${ultimo.temperatura.toFixed(1)} °C (proyección +2 h: ${tempProyectada2h.toFixed(1)} °C). Mantener circulación mínima continua en líneas expuestas de captación.`,
    });
  } else if (nTemp === 'preventivo') {
    sensoresCubiertos.add('temperatura');
    recomendaciones.push({
      id: 'f1-descenso-termico',
      fase: 'FASE 01',
      nivel: 'preventivo',
      horizonte: '2 – 4 h',
      titulo: 'Vigilar descenso térmico en captación',
      detalle: `Se estima enfriamiento hacia ${tempProyectada2h.toFixed(1)} °C. Evitar paradas prolongadas del flujo para prevenir escarcha en válvulas de entrada.`,
    });
  }

  if (nLluvia !== 'optimo') {
    sensoresCubiertos.add('aguaAnalogico');
    recomendaciones.push({
      id: 'f1-lluvia',
      fase: 'FASE 01',
      nivel: nLluvia,
      horizonte: '30 – 60 min',
      titulo: 'Anticipar arrastre de sedimentos por lluvia en bofedal',
      detalle: `Sensor de lluvia en ${ultimo.aguaAnalogico} ADC. Inspeccionar rejilla de desbaste y preparar purga preventiva antes de que la turbidez alcance Fase 02.`,
    });
  }

  if (nSuelo !== 'optimo') {
    sensoresCubiertos.add('suelo');
    recomendaciones.push({
      id: 'f1-suelo',
      fase: 'FASE 01',
      nivel: nSuelo,
      horizonte: '1 – 2 h',
      titulo: ultimo.suelo > 2800 ? 'Suelo de bofedal saturado — vigilar lodos' : 'Baja humedad en bofedal — vigilar recarga',
      detalle: ultimo.suelo > 2800
        ? `Humedad del terreno en ${ultimo.suelo} ADC indica alta saturación con posible arrastre de finos en la bocatoma.`
        : `Lectura baja (${ultimo.suelo} ADC). Monitorear disponibilidad de caudal en el punto de captación.`,
    });
  }

  if (nHum !== 'optimo') {
    sensoresCubiertos.add('humedad');
    recomendaciones.push({
      id: 'f1-humedad',
      fase: 'FASE 01',
      nivel: nHum,
      horizonte: 'Turno actual',
      titulo: ultimo.humedad > 84 ? 'Condensación potencial en gabinete de captación' : 'Baja humedad ambiental en estación',
      detalle: `Humedad relativa en ${ultimo.humedad.toFixed(0)}%. Revisar sellado IP y desecante en el nodo ESP32-01.`,
    });
  }

  const fase01: EvaluacionFase = {
    codigo: 'FASE 01',
    nombre: 'Pre-Filtración y Captación',
    nivel: nivelF1,
    estadoTexto: etiquetaFase(nivelF1),
    resumen:
      nivelF1 === 'optimo'
        ? `Captación estable: ${ultimo.temperatura.toFixed(1)} °C (proy. +2h: ${tempProyectada2h.toFixed(1)} °C), sin lluvia activa ni saturación crítica.`
        : nTemp !== 'optimo'
          ? `Condición térmica relevante en ingreso (${ultimo.temperatura.toFixed(1)} °C; proy. +2h: ${tempProyectada2h.toFixed(1)} °C).`
          : `Variación ambiental registrada en bofedal/captación con posible impacto en el agua cruda.`,
    metricas: [
      { etiqueta: 'Temp. Amb.', valor: `${ultimo.temperatura.toFixed(1)} °C`, detalle: `Proy. ${tempProyectada2h.toFixed(1)}°`, nivel: nTemp },
      { etiqueta: 'Humedad', valor: `${ultimo.humedad.toFixed(0)} %`, nivel: nHum },
      { etiqueta: 'Lluvia', valor: `${ultimo.aguaAnalogico} ADC`, detalle: ultimo.aguaAnalogico > 2500 ? 'Activa' : 'Seco', nivel: nLluvia },
      { etiqueta: 'Suelo', valor: `${ultimo.suelo} ADC`, nivel: nSuelo },
    ],
  };

  // =========================================================================
  // FASE 02: FILTRADO PRINCIPAL (tds, turbidez, ph, caudal)
  // =========================================================================
  const nTurb: NivelAlertaOperativa =
    ultimo.turbidez > 5.0
      ? 'critico'
      : ultimo.turbidez > 3.8 || dTurbidezH > 1.8 || anomalos.has('turbidez')
        ? 'preventivo'
        : 'optimo';

  const nPh: NivelAlertaOperativa =
    ultimo.ph < 6.5 || ultimo.ph > 8.5
      ? 'critico'
      : ultimo.ph < 6.8 || ultimo.ph > 8.2 || anomalos.has('ph')
        ? 'preventivo'
        : 'optimo';

  const nTds: NivelAlertaOperativa =
    ultimo.tds > 1000
      ? 'critico'
      : ultimo.tds > 500 || anomalos.has('tds')
        ? 'preventivo'
        : 'optimo';

  const nCaudal: NivelAlertaOperativa =
    (ultimo.caudal > 0 && ultimo.caudal < 10.0) || ultimo.caudal > 23.0
      ? 'critico'
      : (ultimo.caudal > 0 && ultimo.caudal < 13.0) || ultimo.caudal > 20.5 || dCaudalH < -1.2 || anomalos.has('caudal')
        ? 'preventivo'
        : 'optimo';

  const nivelF2 = peorNivel(nTurb, nPh, nTds, nCaudal);

  if (nTurb !== 'optimo' || (ultimo.caudal > 0 && ultimo.caudal < 13.0)) {
    sensoresCubiertos.add('turbidez');
    if (ultimo.caudal < 13.0) sensoresCubiertos.add('caudal');
    recomendaciones.push({
      id: 'f2-retrolavado',
      fase: 'FASE 02',
      nivel: nTurb === 'critico' || nCaudal === 'critico' ? 'critico' : 'preventivo',
      horizonte: nTurb === 'critico' ? 'Inmediato' : 'Próximos 30 min',
      titulo: 'Ejecutar retrolavado y purga del lecho filtrante',
      detalle: `Turbidez en ${ultimo.turbidez.toFixed(1)} NTU (${describirTendencia(dTurbidezH, 0.4, 'NTU')}) y caudal en ${ultimo.caudal.toFixed(1)} L/min. Reducir ingreso 30% y purgar fondo hasta estabilizar < 3.0 NTU.`,
    });
  }

  if (nPh !== 'optimo') {
    sensoresCubiertos.add('ph');
    recomendaciones.push({
      id: 'f2-ph',
      fase: 'FASE 02',
      nivel: nPh,
      horizonte: nPh === 'critico' ? 'Inmediato' : 'Próximos 30 min',
      titulo: ultimo.ph < 6.8 ? 'Corregir acidez y contrastar sonda de pH' : 'Corregir alcalinidad y contrastar sonda de pH',
      detalle: `pH actual en ${ultimo.ph.toFixed(2)} (norma ECA: 6.5 – 8.5). Verificar neutralización y validar calibración con buffer pH 7.0 / 4.0.`,
    });
  }

  if (nTds !== 'optimo') {
    sensoresCubiertos.add('tds');
    recomendaciones.push({
      id: 'f2-tds',
      fase: 'FASE 02',
      nivel: nTds,
      horizonte: nTds === 'critico' ? 'Inmediato' : 'Próximas 2 h',
      titulo: 'Revisar retención de sólidos disueltos (TDS)',
      detalle: `TDS en ${ultimo.tds.toFixed(0)} ppm. Verificar desgaste de cartuchos/membranas de carbón y retención de sales en Fase 02.`,
    });
  }

  if (ultimo.caudal > 20.5) {
    sensoresCubiertos.add('caudal');
    recomendaciones.push({
      id: 'f2-caudal-alto',
      fase: 'FASE 02',
      nivel: nCaudal,
      horizonte: 'Próximos 15 min',
      titulo: 'Modular válvula de ingreso por sobrecarga hidráulica',
      detalle: `Caudal en ${ultimo.caudal.toFixed(1)} L/min reduce el tiempo de residencia en filtro. Regular entre 16 y 19 L/min.`,
    });
  }

  const fase02: EvaluacionFase = {
    codigo: 'FASE 02',
    nombre: 'Filtrado Principal (Calidad ECA)',
    nivel: nivelF2,
    estadoTexto: etiquetaFase(nivelF2),
    resumen:
      nivelF2 === 'optimo'
        ? `Agua filtrada dentro de norma ECA-Agua (pH ${ultimo.ph.toFixed(2)}, ${ultimo.turbidez.toFixed(1)} NTU, ${ultimo.tds.toFixed(0)} ppm) con flujo estable.`
        : `Parámetros fisicoquímicos o hidráulicos requieren seguimiento en el tren de filtración principal.`,
    metricas: [
      { etiqueta: 'Turbidez', valor: `${ultimo.turbidez.toFixed(1)} NTU`, detalle: describirTendencia(dTurbidezH, 0.4, 'NTU'), nivel: nTurb },
      { etiqueta: 'pH', valor: `${ultimo.ph.toFixed(2)}`, detalle: 'ECA 6.5–8.5', nivel: nPh },
      { etiqueta: 'TDS', valor: `${ultimo.tds.toFixed(0)} ppm`, nivel: nTds },
      { etiqueta: 'Caudal', valor: `${ultimo.caudal.toFixed(1)} L/m`, detalle: describirTendencia(dCaudalH, 0.5, 'L/m'), nivel: nCaudal },
    ],
  };

  // =========================================================================
  // FASE 03: POST-FILTRACIÓN Y ENTORNO (presion, aire UV, sedimento, temp_liquido)
  // =========================================================================
  let etiquetaViento = 'Estable';
  let nPresion: NivelAlertaOperativa = anomalos.has('presion') ? 'preventivo' : 'optimo';
  if (dPresionH <= -0.9) {
    etiquetaViento = 'Más ráfagas';
    nPresion = 'preventivo';
  } else if (dPresionH >= 0.6 || (Math.abs(dPresionH) < 0.35 && ultimo.presion >= 731)) {
    etiquetaViento = 'Menor viento';
  }

  const nTempLiq: NivelAlertaOperativa =
    ultimo.temp_liquido <= 4.0 || ultimo.temp_liquido > 32
      ? 'critico'
      : ultimo.temp_liquido <= 7.0 || ultimo.temp_liquido > 26 || dTempLiqH <= -1.0 || anomalos.has('temp_liquido')
        ? 'preventivo'
        : 'optimo';

  const nUv: NivelAlertaOperativa =
    ultimo.aire > 3300
      ? 'preventivo'
      : anomalos.has('aire')
        ? 'preventivo'
        : 'optimo';

  const nSed: NivelAlertaOperativa =
    ultimo.sedimento > 50
      ? 'critico'
      : ultimo.sedimento > 25 || anomalos.has('sedimento')
        ? 'preventivo'
        : 'optimo';

  const nivelF3 = peorNivel(nPresion, nTempLiq, nUv, nSed);

  if (nTempLiq !== 'optimo') {
    sensoresCubiertos.add('temp_liquido');
    recomendaciones.push({
      id: 'f3-temp-liquido',
      fase: 'FASE 03',
      nivel: nTempLiq,
      horizonte: '1 – 2 h',
      titulo: ultimo.temp_liquido <= 7.0 ? 'Proteger línea de agua tratada contra enfriamiento' : 'Vigilar calentamiento de agua almacenada',
      detalle: ultimo.temp_liquido <= 7.0
        ? `Temperatura del líquido en ${ultimo.temp_liquido.toFixed(1)} °C (${describirTendencia(dTempLiqH, 0.3, '°C')}). Asegurar aislamiento en descarga de Fase 03.`
        : `Agua tratada en ${ultimo.temp_liquido.toFixed(1)} °C. Verificar sombreado del tanque de almacenamiento para evitar proliferación biológica.`,
    });
  }

  if (nSed !== 'optimo') {
    sensoresCubiertos.add('sedimento');
    recomendaciones.push({
      id: 'f3-sedimento',
      fase: 'FASE 03',
      nivel: nSed,
      horizonte: 'Próximos 30 min',
      titulo: 'Revisar calidad de aire y polvo en área de post-filtración',
      detalle: `Sensor MQ135 en ${ultimo.sedimento.toFixed(0)} PPM. Comprobar hermeticidad de tapas del reservorio y ventilación de la caseta.`,
    });
  }

  if (nUv !== 'optimo') {
    sensoresCubiertos.add('aire');
    recomendaciones.push({
      id: 'f3-uv',
      fase: 'FASE 03',
      nivel: nUv,
      horizonte: 'Turno actual',
      titulo: 'Alta radiación solar UV en estación de salida',
      detalle: `Sensor UV en ${ultimo.aire} ADC. Confirmar cobertura opaca del reservorio para impedir crecimiento de algas en el agua tratada.`,
    });
  }

  if (dPresionH <= -0.9) {
    sensoresCubiertos.add('presion');
    recomendaciones.push({
      id: 'f3-presion',
      fase: 'FASE 03',
      nivel: 'preventivo',
      horizonte: '1 – 3 h',
      titulo: 'Caída barométrica — prever incremento de ráfagas',
      detalle: `Presión en ${ultimo.presion.toFixed(1)} hPa (${describirTendencia(dPresionH, 0.3, 'hPa')}). Asegurar cubiertas y sellos de la estación ante polvo en suspensión.`,
    });
  }

  const fase03: EvaluacionFase = {
    codigo: 'FASE 03',
    nombre: 'Post-Filtración y Entorno',
    nivel: nivelF3,
    estadoTexto: etiquetaFase(nivelF3),
    resumen:
      nivelF3 === 'optimo'
        ? `Salida y entorno controlados: agua tratada a ${ultimo.temp_liquido.toFixed(1)} °C, presión ${ultimo.presion.toFixed(1)} hPa (${etiquetaViento.toLowerCase()}) y caseta limpia.`
        : `Se detectaron variaciones en las condiciones de salida o entorno de almacenamiento.`,
    metricas: [
      { etiqueta: 'Temp. Agua', valor: `${ultimo.temp_liquido.toFixed(1)} °C`, nivel: nTempLiq },
      { etiqueta: 'Presión', valor: `${ultimo.presion.toFixed(1)} hPa`, detalle: etiquetaViento, nivel: nPresion },
      { etiqueta: 'Solar UV', valor: `${ultimo.aire} ADC`, nivel: nUv },
      { etiqueta: 'Aire / Sed.', valor: `${ultimo.sedimento.toFixed(0)} PPM`, nivel: nSed },
    ],
  };

  // Agregar anomalías puntuales reportadas por el backend para cualquier sensor no cubierto aún
  for (const key of anomalos) {
    if (sensoresCubiertos.has(key)) continue;
    const meta = META_SENSOR[key];
    if (!meta) continue;
    recomendaciones.push({
      id: `anom-${key}`,
      fase: meta.fase,
      nivel: 'preventivo',
      horizonte: 'Revisión turno',
      titulo: `Desviación atípica detectada en ${meta.nombre}`,
      detalle: `El patrón reciente difiere del histórico del turno. ${meta.accion}`,
    });
  }

  // Garantizar que las 3 Fases siempre tengan al menos una directiva/confirmación visible
  const tieneF1 = recomendaciones.some((r) => r.fase === 'FASE 01');
  const tieneF2 = recomendaciones.some((r) => r.fase === 'FASE 02');
  const tieneF3 = recomendaciones.some((r) => r.fase === 'FASE 03');

  if (!tieneF1) {
    recomendaciones.push({
      id: 'ok-f1',
      fase: 'FASE 01',
      nivel: 'optimo',
      horizonte: 'Turno actual',
      titulo: 'Captación y entorno de entrada en régimen normal',
      detalle: `Temperatura en ${ultimo.temperatura.toFixed(1)} °C (proyección +2 h: ${tempProyectada2h.toFixed(1)} °C), humedad ${ultimo.humedad.toFixed(0)}% y bofedal estable sin indicios de lluvia o helada.`,
    });
  }
  if (!tieneF2) {
    recomendaciones.push({
      id: 'ok-f2',
      fase: 'FASE 02',
      nivel: 'optimo',
      horizonte: 'Turno actual',
      titulo: 'Mantener régimen actual de filtración principal',
      detalle: `Cumplimiento íntegro de norma ECA-Agua (pH ${ultimo.ph.toFixed(2)}, turbidez ${ultimo.turbidez.toFixed(1)} NTU, TDS ${ultimo.tds.toFixed(0)} ppm) con flujo continuo de ${ultimo.caudal.toFixed(1)} L/min.`,
    });
  }
  if (!tieneF3) {
    recomendaciones.push({
      id: 'ok-f3',
      fase: 'FASE 03',
      nivel: 'optimo',
      horizonte: 'Próximas 2 h',
      titulo: 'Almacenamiento y salida en condiciones estables',
      detalle: `Agua tratada a ${ultimo.temp_liquido.toFixed(1)} °C, ambiente de caseta limpio (${ultimo.sedimento.toFixed(0)} PPM) y condición barométrica favorable (${etiquetaViento.toLowerCase()}).`,
    });
  }

  // Ordenar siempre por severidad: crítico -> preventivo -> óptimo (y luego por fase)
  const peso: Record<NivelAlertaOperativa, number> = { critico: 0, preventivo: 1, optimo: 2 };
  recomendaciones.sort((a, b) => peso[a.nivel] - peso[b.nivel] || a.fase.localeCompare(b.fase));

  const metricasTodas = [...fase01.metricas, ...fase02.metricas, ...fase03.metricas];
  const sensoresEnAlerta = metricasTodas.filter((m) => m.nivel !== 'optimo').length;
  const estadoGeneral = peorNivel(nivelF1, nivelF2, nivelF3);

  const etiquetaGeneral =
    estadoGeneral === 'critico'
      ? 'Atención Requerida'
      : estadoGeneral === 'preventivo'
        ? 'Vigilancia Preventiva'
        : '3 Fases Conformes';

  const resumenEjecutivo =
    estadoGeneral === 'critico'
      ? `${sensoresEnAlerta} de 12 sensores requieren intervención operativa en planta.`
      : estadoGeneral === 'preventivo'
        ? `${12 - sensoresEnAlerta}/12 sensores estables · ${sensoresEnAlerta} en vigilancia preventiva.`
        : '12/12 sensores conformes en Fase 01, Fase 02 y Fase 03 bajo norma ECA-Agua.';

  return {
    estadoGeneral,
    etiquetaGeneral,
    resumenEjecutivo,
    fases: [fase01, fase02, fase03],
    recomendaciones: recomendaciones.slice(0, 6),
    sensoresEvaluados: 12,
    sensoresEnAlerta,
    actualizadoEn: ahora,
  };
}
