import { Injectable } from '@angular/core';
import { format } from 'date-fns';
import type { jsPDF } from 'jspdf';
import { TelemetriaLog } from '../../domains/telemetria/modelos/telemetria.model';
import { RangoExportacion, ResumenReporte, filtrarPorRango } from '../estado/resumen-reporte';

const FORMATO_HORA = 'yyyy-MM-dd HH:mm:ss';
const COLUMNAS_CSV = [
  'hora_local', 'temperatura_C', 'humedad_pct', 'ph', 'suelo_adc', 'presion_hPa', 'aire_adc', 'tds_ppm',
  'turbidez_NTU', 'sedimento_ppm', 'temp_liquido_C', 'agua_adc', 'caudal_Lmin', 'volumen_L',
  'estado', 'sensores_anomalos', 'score_ia',
] as const;

export function construirCsv(logs: readonly TelemetriaLog[]): string {
  const filas = logs.map((l) => [
    format(l.hora, FORMATO_HORA), l.temperatura, l.humedad, l.ph, l.suelo, l.presion, l.aire, l.tds,
    l.turbidez, l.sedimento, l.temp_liquido, l.aguaAnalogico, l.caudal, l.volumenLitros,
    l.estado, (l.anomalousSensors ?? []).join(';'), l.anomalyScore ?? 0,
  ].join(','));
  return [COLUMNAS_CSV.join(','), ...filas].join('\r\n');
}

/** Exportación de reportes ejecutivos (CSV y PDF) filtrados por rango horario / turno. */
@Injectable({ providedIn: 'root' })
export class ReporteService {
  exportarCsv(serie: readonly TelemetriaLog[], rango: RangoExportacion): boolean {
    const logs = filtrarPorRango(serie, rango);
    if (logs.length === 0) return false;
    const contenido = `\uFEFF${construirCsv(logs)}`;
    this.descargar(new Blob([contenido], { type: 'text/csv;charset=utf-8' }), `WayraYaku_Data_${rango}_${this.sello()}.csv`);
    return true;
  }

  async exportarPdf(resumen: ResumenReporte, captura: HTMLElement | null): Promise<void> {
    const [{ jsPDF: JsPdf }, htmlToImage] = await Promise.all([import('jspdf'), import('html-to-image')]);
    const pdf = new JsPdf('portrait', 'mm', 'a4');
    this.dibujarPortada(pdf, resumen);
    if (captura) await this.anexarCaptura(pdf, captura, htmlToImage.toPng);
    pdf.save(`WayraYaku_ReporteIA_${resumen.rango}_${this.sello()}.pdf`);
  }

  private async anexarCaptura(
    pdf: jsPDF,
    elemento: HTMLElement,
    toPng: (el: HTMLElement, opts: { pixelRatio: number; backgroundColor: string }) => Promise<string>,
  ): Promise<void> {
    const png = await toPng(elemento, { pixelRatio: 1.5, backgroundColor: '#0a0a0a' });
    const { width, height } = pdf.getImageProperties(png);
    pdf.addPage('a4', 'landscape');
    const ancho = pdf.internal.pageSize.getWidth();
    const alto = Math.min((height * ancho) / width, pdf.internal.pageSize.getHeight());
    pdf.addImage(png, 'PNG', 0, 0, (width * alto) / height, alto);
  }

  private dibujarPortada(pdf: jsPDF, r: ResumenReporte): void {
    pdf.setFont('helvetica', 'bold').setFontSize(16);
    pdf.text('Wayra Yaku - Reporte Ejecutivo de Monitoreo', 14, 18);
    pdf.setFont('helvetica', 'normal').setFontSize(9).setTextColor(90);
    pdf.text('Universidad Nacional San Cristobal de Huamanga - Cabecera Cachi-Apacheta (4,330 m.s.n.m.)', 14, 24);
    const periodo = r.desde && r.hasta ? `${format(r.desde, FORMATO_HORA)}  a  ${format(r.hasta, FORMATO_HORA)}` : 'Sin datos';
    pdf.text(`Periodo: ${r.tituloRango} | ${periodo}`, 14, 30);
    pdf.text(`Generado: ${format(r.generadoEn, FORMATO_HORA)} | Operador: ${r.usuario} | Enlace: ${r.red.estado}`, 14, 35);
    this.dibujarDiagnostico(pdf, r);
    this.dibujarTabla(pdf, r);
  }

  private dibujarDiagnostico(pdf: jsPDF, r: ResumenReporte): void {
    pdf.setTextColor(20).setFont('helvetica', 'bold').setFontSize(11).text('Resumen Operativo', 14, 46);
    pdf.setFont('helvetica', 'normal').setFontSize(9.5);
    pdf.text(pdf.splitTextToSize(r.diagnostico, 182), 14, 52);
  }

  private dibujarTabla(pdf: jsPDF, r: ResumenReporte): void {
    const columnas = ['Sensor', 'Actual', 'Min', 'Prom', 'Max', 'Anom.', 'Norma'];
    const x = [14, 78, 104, 126, 148, 170, 184];
    let y = 82;
    pdf.setFont('helvetica', 'bold').setFontSize(9);
    columnas.forEach((c, i) => pdf.text(c, x[i], y));
    pdf.setFont('helvetica', 'normal');
    for (const s of r.sensores) {
      y += 7;
      const celdas = [
        `${s.nombre} (${s.unidad})`, s.actual.toFixed(2), s.minimo.toFixed(2), s.promedio.toFixed(2),
        s.maximo.toFixed(2), String(s.anomalias), s.norma === 'sin-norma' ? '-' : s.norma === 'cumple' ? 'Cumple' : 'EXCEDE',
      ];
      celdas.forEach((c, i) => pdf.text(c, x[i], y));
    }
  }

  private descargar(blob: Blob, nombre: string): void {
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombre;
    enlace.click();
    URL.revokeObjectURL(url);
  }

  private sello(): string {
    return format(new Date(), 'yyyyMMdd_HHmm');
  }
}

