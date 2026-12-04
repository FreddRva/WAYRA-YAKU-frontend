import { Component, Input, Signal, HostListener, effect, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { NgxEchartsModule, provideEchartsCore } from 'ngx-echarts';
import * as echarts from 'echarts/core';
import type { ECharts, EChartsCoreOption } from 'echarts/core';
import { LineChart, ScatterChart, EffectScatterChart } from 'echarts/charts';
import {
  GridComponent,
  TooltipComponent,
  DataZoomComponent,
  MarkLineComponent,
  MarkAreaComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

import { TelemetriaLog } from '../../../telemetria/modelos/telemetria.model';
import { SensorData } from '../../modelos/sensor.model';
import {
  VENTANAS,
  VENTANA_POR_DEFECTO,
  VentanaTemporal,
  configVentana,
  ConfigVentana,
} from '../../../../core/estado/ventana-temporal';
import { EvaluacionNorma, evaluarNorma, limiteNormativo } from '../../utilidades/norma-eca';
import { calcularEstadisticas, extraerAnomalias, extraerPuntos } from './grafico-datos.utils';
import { construirCapasIA, ruidoMinimo } from './grafico-ia.utils';
import { construirOpciones, sinZoomManual } from './grafico-sensor.utils';
import { CAPAS_INICIALES, CapaGrafico, CapasGrafico, DatosGrafico, Estadisticas } from './grafico.types';
import { percentil } from '../../../../core/estado/eficiencia';

echarts.use([
  LineChart,
  ScatterChart,
  EffectScatterChart,
  GridComponent,
  TooltipComponent,
  DataZoomComponent,
  MarkLineComponent,
  MarkAreaComponent,
  CanvasRenderer,
]);

interface DataZoomRango { start: number; end: number }

export interface ResumenVentana extends Estadisticas {
  actual: number;
  anomalo: boolean;
  norma: EvaluacionNorma;
  normaEtiqueta: string | null;
  eficiencia?: {
    porcentaje: number;
    p95Referencia: number;
    etiqueta: string;
  } | null;
  proyeccion?: {
    valor: number;
    horizonteMin: number;
    tendencia: 'ascenso' | 'descenso' | 'estable';
  } | null;
}

@Component({
  selector: 'app-grafico-sensor',
  standalone: true,
  imports: [CommonModule, NgxEchartsModule, MatIconModule],
  providers: [provideEchartsCore({ echarts })],
  styleUrl: './grafico-sensor.css',
  templateUrl: './grafico-sensor.component.html',
  host: {
    class: 'flex flex-col flex-1 min-w-0 w-full h-full overflow-hidden'
  }
})
export class GraficoSensorComponent {
  @Input({ required: true }) sensor!: SensorData;
  /** Serie cronológica (antigua → reciente) con búfer FIFO de 24 h. */
  @Input({ required: true }) serieSignal!: Signal<readonly TelemetriaLog[]>;
  @Input() sensoresSignal?: Signal<readonly SensorData[]>;

  readonly ventanas = VENTANAS;
  readonly ventana = signal<VentanaTemporal>(VENTANA_POR_DEFECTO);
  readonly capas = signal<CapasGrafico>(CAPAS_INICIALES);
  readonly compararId = signal<string | null>(null);
  readonly pausado = signal(false);
  readonly seguirVivo = signal(true);
  readonly resumen = signal<ResumenVentana | null>(null);

  readonly comparables = computed(() => (this.sensoresSignal?.() ?? []).filter((s) => s.id !== this.sensor.id));

  opcionesIniciales: EChartsCoreOption | null = null;
  private instancia?: ECharts;
  private aplicandoOpciones = false;

  constructor() {
    effect(() => {
      const serie = this.serieSignal();
      const ventana = configVentana(this.ventana());
      const capas = this.capas();
      const comparado = (this.sensoresSignal?.() ?? []).find((s) => s.id === this.compararId()) ?? null;
      const seguirVivo = this.seguirVivo();
      if (this.pausado()) return;
      this.renderizar(serie, ventana, capas, comparado, seguirVivo);
    });
  }

  get tieneNorma(): boolean {
    return limiteNormativo(this.sensor.id) !== null;
  }

  private renderizar(
    serie: readonly TelemetriaLog[],
    ventana: ConfigVentana,
    capas: CapasGrafico,
    comparado: SensorData | null,
    seguirVivo: boolean,
  ): void {
    const fin = serie.length ? serie[serie.length - 1].hora.getTime() : Date.now();
    const datos = this.extraerDatos(serie, fin - ventana.duracionMs, comparado);
    const rangoSensor = this.sensor.max - this.sensor.min;
    const ia = construirCapasIA({
      puntos: datos.principal,
      anomalias: datos.anomalias,
      capas,
      horizonteMs: ventana.horizonteMs,
      ruidoMin: ruidoMinimo(datos.principal, rangoSensor),
      noNegativo: this.sensor.min >= 0,
    });
    const resumen = this.calcularResumen(serie, datos, ia.series, ventana);
    this.resumen.set(resumen);
    const opciones = construirOpciones(
      { sensor: this.sensor, comparado, ventana, capas, seguirVivo, eficiencia: resumen?.eficiencia },
      datos,
      ia
    );
    this.aplicar(opciones, seguirVivo);
  }

  private extraerDatos(serie: readonly TelemetriaLog[], desde: number, comparado: SensorData | null): DatosGrafico {
    const anomalias = extraerAnomalias(serie, this.sensor.id, desde);
    return {
      principal: extraerPuntos(serie, this.sensor.id, desde),
      comparado: comparado ? extraerPuntos(serie, comparado.id, desde) : [],
      anomalias,
      anomaliasTs: new Set(anomalias.map((p) => p[0])),
    };
  }

  private calcularResumen(
    serie: readonly TelemetriaLog[],
    datos: DatosGrafico,
    seriesIA: readonly unknown[],
    ventana: ConfigVentana,
  ): ResumenVentana | null {
    if (datos.principal.length === 0) return null;
    const ultimo = datos.principal[datos.principal.length - 1];
    const limite = limiteNormativo(this.sensor.id);

    let eficiencia: ResumenVentana['eficiencia'] = null;
    if (this.sensor.id === 'turbidez' || this.sensor.id === 'tds') {
      const valores = serie
        .map((l) => (l as unknown as Record<string, number>)[this.sensor.id])
        .filter((v) => typeof v === 'number' && v > 0);
      if (valores.length >= 8) {
        const p95 = percentil(valores, 95);
        if (p95 > 0) {
          const porcentaje = Math.min(100, Math.max(0, ((p95 - ultimo[1]) / p95) * 100));
          eficiencia = {
            porcentaje,
            p95Referencia: p95,
            etiqueta: this.sensor.id === 'turbidez' ? 'Turbidez' : 'TDS',
          };
        }
      }
    }

    let proyeccion: ResumenVentana['proyeccion'] = null;
    const serieProy = seriesIA.find((s) => (s as { id?: string })?.id === 'proyeccion') as
      | { data?: [number, number][] }
      | undefined;
    if (serieProy?.data && serieProy.data.length > 1) {
      const finProy = serieProy.data[serieProy.data.length - 1][1];
      const delta = finProy - ultimo[1];
      const umbral = Math.max(Math.abs(ultimo[1]) * 0.015, 0.15);
      proyeccion = {
        valor: finProy,
        horizonteMin: Math.round(ventana.horizonteMs / 60_000),
        tendencia: delta > umbral ? 'ascenso' : delta < -umbral ? 'descenso' : 'estable',
      };
    }

    return {
      ...calcularEstadisticas(datos.principal),
      actual: ultimo[1],
      anomalo: datos.anomaliasTs.has(ultimo[0]),
      norma: evaluarNorma(this.sensor.id, ultimo[1]),
      normaEtiqueta: limite?.etiqueta ?? null,
      eficiencia,
      proyeccion,
    };
  }

  private aplicar(opciones: EChartsCoreOption, seguirVivo: boolean): void {
    if (!this.instancia) {
      this.opcionesIniciales = opciones;
      return;
    }
    this.aplicandoOpciones = true;
    this.instancia.setOption(sinZoomManual(opciones, seguirVivo, false), { replaceMerge: ['series', 'yAxis'] });
    this.aplicandoOpciones = false;
  }

  onChartInit(ec: ECharts): void {
    this.instancia = ec;
    setTimeout(() => ec.resize(), 50);
    setTimeout(() => ec.resize(), 200);
    setTimeout(() => ec.resize(), 500);
  }

  @HostListener('window:resize')
  onResize(): void {
    this.instancia?.resize();
  }

  /** Cualquier zoom/paneo del usuario suspende el seguimiento automático del último dato. */
  alZoomUsuario(): void {
    if (!this.aplicandoOpciones && this.seguirVivo()) this.seguirVivo.set(false);
  }

  setVentana(id: VentanaTemporal): void {
    this.ventana.set(id);
    this.seguirVivo.set(true);
  }

  alternarCapa(capa: CapaGrafico): void {
    this.capas.update((c) => ({ ...c, [capa]: !c[capa] }));
  }

  comparar(sensorId: string): void {
    this.compararId.set(sensorId || null);
  }

  @HostListener('window:keydown.space', ['$event'])
  alPresionarEspacio(evento: Event): void {
    const activo = document.activeElement?.tagName;
    if (activo === 'INPUT' || activo === 'TEXTAREA' || activo === 'SELECT') return;
    evento.preventDefault();
    this.alternarPausa();
  }

  alternarPausa(): void {
    this.pausado.update((p) => !p);
  }

  volverEnVivo(): void {
    this.seguirVivo.set(true);
  }

  acercar(): void {
    this.ajustarZoom(10);
  }

  alejar(): void {
    this.ajustarZoom(-10);
  }

  private ajustarZoom(delta: number): void {
    const rango = (this.instancia?.getOption() as { dataZoom?: DataZoomRango[] } | undefined)?.dataZoom?.[0];
    if (!rango) return;
    let inicio = Math.max(0, rango.start + delta);
    let fin = Math.min(100, rango.end - delta);
    if (fin - inicio < 2) {
      const centro = (rango.start + rango.end) / 2;
      inicio = centro - 1;
      fin = centro + 1;
    }
    this.instancia?.dispatchAction({ type: 'dataZoom', start: inicio, end: fin });
  }

  descargarGrafico(): void {
    if (!this.instancia) return;
    const url = this.instancia.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#0a0a0a' });
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `grafica_${this.sensor.id}_${this.ventana()}_${Date.now()}.png`;
    enlace.click();
  }
}
