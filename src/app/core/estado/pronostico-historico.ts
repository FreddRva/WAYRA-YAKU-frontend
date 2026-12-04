import { TelemetriaLog } from '../../domains/telemetria/modelos/telemetria.model';
import { NivelAlertaOperativa } from './pronostico-operativo';

export interface EstadisticaMensual {
  mes_num: number;
  mes_nombre: string;
  regimen: string;
  temp_min_prom: number;
  temp_max_prom: number;
  noches_helada_pct: number;
  dias_lluvia_pct: number;
  turbidez_cruda_prom: number;
  humedad_prom: number;
}

export interface PronosticoDia {
  fecha: string;
  etiqueta: string;
  temp_min: number;
  temp_max: number;
  prob_lluvia: number;
  prob_helada: number;
  turbidez_est: number;
  ph_est: number;
  tds_est: number;
  caudal_est?: number;
  temp_agua_est?: number;
  uv_est?: number;
  sedimento_est?: number;
  riesgo: NivelAlertaOperativa;
  estado_filtro: string;
}

export interface PronosticoHistorico {
  generado_en: string;
  fuente?: 'servidor' | 'local';
  base_historica: {
    registros_historicos: number;
    dias_recientes_bd: number;
    muestras_recientes_bd: number;
    anomalias_recientes: number;
  };
  filtracion_7d: {
    nivel: NivelAlertaOperativa;
    turbidez_actual: number;
    turbidez_max_7d: number;
    ph_proyectado: number;
    tds_proyectado: number;
    caudal_actual: number;
    caudal_proyectado?: number;
    dias_para_retrolavado: number;
    resumen: string;
  };
  clima_72h: {
    nivel: NivelAlertaOperativa;
    prob_lluvia_manana: number;
    prob_lluvia_max_72h: number;
    temp_min_manana: number;
    temp_max_manana: number;
    temp_min_7d: number;
    prob_helada_max_7d: number;
    temp_agua_actual: number;
    humedad_actual?: number;
    suelo_actual?: number;
    resumen: string;
  };
  post_filtracion_7d?: {
    nivel: NivelAlertaOperativa;
    temp_agua_min_7d: number;
    presion_actual: number;
    tendencia_presion: string;
    uv_max_7d: number;
    sedimento_max_7d: number;
    resumen: string;
  };
  estacional: {
    nivel: NivelAlertaOperativa;
    mes_anterior: EstadisticaMensual;
    mes_actual: EstadisticaMensual;
    mes_siguiente: EstadisticaMensual;
    resumen: string;
  };
  pronostico_dias: PronosticoDia[];
}

/** Climatología real de 2 años (17,544 registros horarios) extraída de Cachi-Apacheta (history.csv). */
const CLIMATOLOGIA_CACHI: Record<number, EstadisticaMensual> = {
  1: { mes_num: 1, mes_nombre: 'Enero', regimen: 'Temporada de lluvias', temp_min_prom: 2.0, temp_max_prom: 9.8, noches_helada_pct: 11, dias_lluvia_pct: 95, turbidez_cruda_prom: 11.9, humedad_prom: 87 },
  2: { mes_num: 2, mes_nombre: 'Febrero', regimen: 'Temporada de lluvias', temp_min_prom: 2.4, temp_max_prom: 9.5, noches_helada_pct: 9, dias_lluvia_pct: 91, turbidez_cruda_prom: 12.2, humedad_prom: 89 },
  3: { mes_num: 3, mes_nombre: 'Marzo', regimen: 'Temporada de lluvias', temp_min_prom: 2.3, temp_max_prom: 9.2, noches_helada_pct: 2, dias_lluvia_pct: 98, turbidez_cruda_prom: 12.5, humedad_prom: 91 },
  4: { mes_num: 4, mes_nombre: 'Abril', regimen: 'Temporada de lluvias', temp_min_prom: 1.5, temp_max_prom: 9.7, noches_helada_pct: 15, dias_lluvia_pct: 83, turbidez_cruda_prom: 10.3, humedad_prom: 84 },
  5: { mes_num: 5, mes_nombre: 'Mayo', regimen: 'Temporada de lluvias', temp_min_prom: 1.1, temp_max_prom: 9.5, noches_helada_pct: 27, dias_lluvia_pct: 65, turbidez_cruda_prom: 9.6, humedad_prom: 77 },
  6: { mes_num: 6, mes_nombre: 'Junio', regimen: 'Transición fría', temp_min_prom: 0.4, temp_max_prom: 9.4, noches_helada_pct: 42, dias_lluvia_pct: 27, turbidez_cruda_prom: 8.5, humedad_prom: 65 },
  7: { mes_num: 7, mes_nombre: 'Julio', regimen: 'Temporada de heladas', temp_min_prom: -0.3, temp_max_prom: 9.2, noches_helada_pct: 58, dias_lluvia_pct: 31, turbidez_cruda_prom: 8.5, humedad_prom: 58 },
  8: { mes_num: 8, mes_nombre: 'Agosto', regimen: 'Temporada de heladas', temp_min_prom: -0.9, temp_max_prom: 9.8, noches_helada_pct: 79, dias_lluvia_pct: 45, turbidez_cruda_prom: 9.0, humedad_prom: 64 },
  9: { mes_num: 9, mes_nombre: 'Septiembre', regimen: 'Temporada de lluvias', temp_min_prom: 0.5, temp_max_prom: 9.8, noches_helada_pct: 37, dias_lluvia_pct: 83, turbidez_cruda_prom: 10.3, humedad_prom: 75 },
  10: { mes_num: 10, mes_nombre: 'Octubre', regimen: 'Temporada de lluvias', temp_min_prom: 0.3, temp_max_prom: 9.7, noches_helada_pct: 42, dias_lluvia_pct: 89, turbidez_cruda_prom: 10.8, humedad_prom: 79 },
  11: { mes_num: 11, mes_nombre: 'Noviembre', regimen: 'Temporada de lluvias', temp_min_prom: 0.9, temp_max_prom: 10.5, noches_helada_pct: 30, dias_lluvia_pct: 82, turbidez_cruda_prom: 10.9, humedad_prom: 75 },
  12: { mes_num: 12, mes_nombre: 'Diciembre', regimen: 'Temporada de lluvias', temp_min_prom: 1.1, temp_max_prom: 10.6, noches_helada_pct: 19, dias_lluvia_pct: 74, turbidez_cruda_prom: 10.4, humedad_prom: 72 },
};

const DIAS_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Genera una proyección local instantánea de los 12 sensores (3 Fases) mientras responde
 * GET /api/telemetry/forecast, usando la misma climatología real de Cachi-Apacheta.
 */
export function calcularPronosticoHistoricoLocal(serie: readonly TelemetriaLog[]): PronosticoHistorico {
  const ahora = new Date();
  const mesAct = ahora.getMonth() + 1;
  const mesAnt = mesAct === 1 ? 12 : mesAct - 1;
  const mesSig = mesAct === 12 ? 1 : mesAct + 1;

  const estAnt = CLIMATOLOGIA_CACHI[mesAnt];
  const estAct = CLIMATOLOGIA_CACHI[mesAct];
  const estSig = CLIMATOLOGIA_CACHI[mesSig];

  const ult = serie.length > 0 ? serie[serie.length - 1] : null;
  const tempAct = ult?.temperatura ?? 15.0;
  const humAct = ult?.humedad ?? 65.0;
  const lluviaAct = ult?.aguaAnalogico ?? 1600;
  const sueloAct = ult?.suelo ?? 2150;
  const turbAct = ult?.turbidez ?? 2.2;
  const phAct = ult?.ph ?? 7.15;
  const tdsAct = ult?.tds ?? 150;
  const caudalAct = ult?.caudal ?? 17.8;
  const presAct = ult?.presion ?? 731.8;
  const uvAct = ult?.aire ?? 520;
  const sedAct = ult?.sedimento ?? 7.0;
  const tempLiqAct = ult?.temp_liquido ?? 14.5;

  const histMedio = (estAct.temp_min_prom + estAct.temp_max_prom) / 2;
  const offsetTemp = clamp(tempAct - histMedio, -4.0, 5.5);

  let bonusLluvia = 0;
  if (lluviaAct > 2500) bonusLluvia += 25;
  if (humAct >= 78) bonusLluvia += 12;
  else if (humAct <= 48) bonusLluvia -= 14;

  const pronostico_dias: PronosticoDia[] = [];
  for (let offset = 1; offset <= 7; offset++) {
    const f = new Date(ahora.getTime() + offset * 86_400_000);
    const estDia = CLIMATOLOGIA_CACHI[f.getMonth() + 1];
    const peso = Math.max(0.25, 1.0 - (offset - 1) * 0.12);
    // Transición suave hacia el próximo mes a medida que avanzan los 7 días
    const fracMes = (offset - 1) / 30;
    const lluviaBase = estDia.dias_lluvia_pct * (1 - fracMes) + estSig.dias_lluvia_pct * fracMes;

    const tMin = +(estDia.temp_min_prom + offsetTemp * peso * 0.55).toFixed(1);
    const tMax = +Math.max(tMin + 4.5, estDia.temp_max_prom + offsetTemp * peso * 0.55).toFixed(1);
    const probLluvia = Math.round(clamp(lluviaBase + bonusLluvia * peso, 5, 95));
    const probHelada = Math.round(clamp(estDia.noches_helada_pct + (tMin <= 1.5 ? 20 : -8 * peso), 2, 92));

    const cargaNtu = Math.max(0, (probLluvia - 45) / 50) * 1.5;
    const turbEst = +clamp(turbAct + cargaNtu, 0.8, 16.0).toFixed(1);
    const phEst = +clamp(phAct - (probLluvia >= 65 ? 0.08 : 0), 6.2, 8.6).toFixed(2);
    const tdsEst = Math.round(clamp(tdsAct + (probLluvia >= 65 ? 16 : 0), 60, 1200));
    const caudalEst = +clamp(caudalAct + (probLluvia >= 70 ? 0.5 : -0.15 * (offset / 7)), 4.0, 26.0).toFixed(1);
    const tempAguaEst = +clamp(tempLiqAct + (tMin - estAct.temp_min_prom) * 0.15, 1.5, 28.0).toFixed(1);
    const uvEst = Math.round(clamp(uvAct * peso + 1150 * (1 - peso) * (probLluvia >= 65 ? 0.8 : 1.05), 100, 3800));
    const sedEst = +clamp(sedAct + (probLluvia >= 65 ? 4.0 : 1.0) * (offset / 7), 2.0, 120.0).toFixed(1);

    let riesgo: NivelAlertaOperativa = 'optimo';
    let estadoFiltro = 'Filtrado estable';
    if (turbEst > 5.0) {
      riesgo = 'critico';
      estadoFiltro = 'Retrolavado requerido';
    } else if (tMin <= 0.5 || tempAguaEst <= 4.0) {
      riesgo = 'critico';
      estadoFiltro = 'Resguardo por helada';
    } else if (turbEst > 3.6 || probLluvia >= 65) {
      riesgo = 'preventivo';
      estadoFiltro = 'Carga por lluvia';
    } else if (tMin <= 2.5 || probHelada >= 35) {
      riesgo = 'preventivo';
      estadoFiltro = 'Vigilancia térmica';
    }

    const dd = String(f.getDate()).padStart(2, '0');
    const mm = String(f.getMonth() + 1).padStart(2, '0');
    pronostico_dias.push({
      fecha: `${f.getFullYear()}-${mm}-${dd}`,
      etiqueta: offset === 1 ? 'Mañana' : `${DIAS_ES[f.getDay()]} ${dd}/${mm}`,
      temp_min: tMin,
      temp_max: tMax,
      prob_lluvia: probLluvia,
      prob_helada: probHelada,
      turbidez_est: turbEst,
      ph_est: phEst,
      tds_est: tdsEst,
      caudal_est: caudalEst,
      temp_agua_est: tempAguaEst,
      uv_est: uvEst,
      sedimento_est: sedEst,
      riesgo,
      estado_filtro: estadoFiltro,
    });
  }

  const manana = pronostico_dias[0];
  const maxTurb7d = Math.max(...pronostico_dias.map((d) => d.turbidez_est));
  const minTemp7d = Math.min(...pronostico_dias.map((d) => d.temp_min));
  const maxLluvia72h = Math.max(...pronostico_dias.slice(0, 3).map((d) => d.prob_lluvia));
  const maxHelada7d = Math.max(...pronostico_dias.map((d) => d.prob_helada));
  const minTempAgua7d = Math.min(...pronostico_dias.map((d) => d.temp_agua_est ?? tempLiqAct));
  const maxUv7d = Math.max(...pronostico_dias.map((d) => d.uv_est ?? uvAct));
  const maxSed7d = Math.max(...pronostico_dias.map((d) => d.sedimento_est ?? sedAct));

  const diasRetrolavado =
    turbAct > 5.0 || caudalAct < 11.5
      ? 0
      : Math.round(clamp((5.0 - turbAct) / Math.max(0.25, (maxTurb7d / 3.5) * 0.45), 1, 14));

  const verboHel = estSig.noches_helada_pct >= estAct.noches_helada_pct ? 'sube hacia' : 'desciende hacia';
  const verboLlu = estSig.dias_lluvia_pct >= estAct.dias_lluvia_pct ? 'sube hacia' : 'baja hacia';

  const nivelEstacional: NivelAlertaOperativa =
    estAct.noches_helada_pct >= 35 && estAct.dias_lluvia_pct < 55
      ? minTemp7d <= 0.5 ? 'critico' : 'preventivo'
      : estAct.dias_lluvia_pct >= 55 ? 'preventivo' : 'optimo';

  const resumenEstacional =
    estAct.noches_helada_pct >= 35 && estAct.dias_lluvia_pct < 55
      ? `En ${estAnt.mes_nombre} hubo ${estAnt.noches_helada_pct}% de noches con helada; en ${estAct.mes_nombre} marca ${estAct.noches_helada_pct}% y ${verboHel} ${estSig.noches_helada_pct}% en ${estSig.mes_nombre}.`
      : `Tras ${estAnt.mes_nombre} (${estAnt.dias_lluvia_pct}% días con lluvia, ${estAnt.noches_helada_pct}% helada), ${estAct.mes_nombre} registra ${estAct.dias_lluvia_pct}% pluvial y ${verboLlu} ${estSig.dias_lluvia_pct}% en ${estSig.mes_nombre}.`;

  const nivelPost: NivelAlertaOperativa =
    minTempAgua7d <= 4.0 || maxSed7d > 50
      ? 'critico'
      : minTempAgua7d <= 7.0 || maxUv7d > 3000 || maxSed7d > 25
        ? 'preventivo'
        : 'optimo';

  return {
    generado_en: ahora.toISOString(),
    fuente: 'local',
    base_historica: {
      registros_historicos: 17544,
      dias_recientes_bd: 1,
      muestras_recientes_bd: serie.length,
      anomalias_recientes: serie.filter((l) => l.estado === 'anomalia').length,
    },
    filtracion_7d: {
      nivel: maxTurb7d > 5.0 ? 'critico' : maxLluvia72h >= 60 || diasRetrolavado <= 3 ? 'preventivo' : 'optimo',
      turbidez_actual: +turbAct.toFixed(2),
      turbidez_max_7d: maxTurb7d,
      ph_proyectado: manana.ph_est,
      tds_proyectado: manana.tds_est,
      caudal_actual: +caudalAct.toFixed(1),
      caudal_proyectado: manana.caudal_est,
      dias_para_retrolavado: diasRetrolavado,
      resumen:
        maxLluvia72h >= 60
          ? `Agua filtrada conforme actualmente (${turbAct.toFixed(1)} NTU, pH ${phAct.toFixed(2)}), pero con ${maxLluvia72h}% prob. de lluvia en 72 h puede aumentar la carga hacia Fase 02. Retrolavado preventivo estimado en ~${diasRetrolavado} días.`
          : `Operación estable prevista los próximos 7 días (turbidez ≤ ${maxTurb7d} NTU, pH ~${manana.ph_est}). Próximo retrolavado preventivo estimado en ~${diasRetrolavado} días.`,
    },
    clima_72h: {
      nivel: minTemp7d <= 1.0 || maxLluvia72h >= 80 ? 'critico' : minTemp7d <= 4.5 || maxLluvia72h >= 55 ? 'preventivo' : 'optimo',
      prob_lluvia_manana: manana.prob_lluvia,
      prob_lluvia_max_72h: maxLluvia72h,
      temp_min_manana: manana.temp_min,
      temp_max_manana: manana.temp_max,
      temp_min_7d: minTemp7d,
      prob_helada_max_7d: maxHelada7d,
      temp_agua_actual: +tempLiqAct.toFixed(1),
      humedad_actual: Math.round(humAct),
      suelo_actual: Math.round(sueloAct),
      resumen: `Mañana: ${manana.prob_lluvia}% prob. de lluvia y mínima de ${manana.temp_min} °C (máx. ${manana.temp_max} °C). Mínima prevista en 7 días: ${minTemp7d} °C.`,
    },
    post_filtracion_7d: {
      nivel: nivelPost,
      temp_agua_min_7d: minTempAgua7d,
      presion_actual: +presAct.toFixed(1),
      tendencia_presion: 'Estable',
      uv_max_7d: maxUv7d,
      sedimento_max_7d: maxSed7d,
      resumen: `Agua tratada estable (~${minTempAgua7d} °C mín.), presión ${presAct.toFixed(1)} hPa, UV máx. ${maxUv7d} ADC y caseta limpia (≤ ${maxSed7d} PPM).`,
    },
    estacional: {
      nivel: nivelEstacional,
      mes_anterior: estAnt,
      mes_actual: estAct,
      mes_siguiente: estSig,
      resumen: resumenEstacional,
    },
    pronostico_dias,
  };
}
