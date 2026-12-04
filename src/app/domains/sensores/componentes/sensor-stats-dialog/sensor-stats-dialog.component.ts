import { Component, Inject, Signal, effect, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { DiagnosticoIA, TelemetriaLog } from '../../../telemetria/modelos/telemetria.model';
import { SensorData } from '../../modelos/sensor.model';
import { GraficoSensorComponent } from '../grafico-sensor/grafico-sensor.component';
import { SensorKpisComponent } from '../sensor-kpis/sensor-kpis.component';
import { getAccentColor } from '../grafico-sensor/grafico-sensor.utils';
import { calcularEstadisticas, extraerPuntos } from '../grafico-sensor/grafico-datos.utils';
import { AuthService } from '../../../../core/servicios/auth.service';
import { MaintenanceService, SensorMaintenanceRecord } from '../../../../core/servicios/maintenance.service';

export interface SensorStatsData {
  sensorId: string;
  /** Serie cronológica (antigua → reciente) con búfer FIFO de 24 h. */
  serieSignal: Signal<readonly TelemetriaLog[]>;
  sensorSignal: Signal<SensorData[]>;
  aiSignal?: Signal<DiagnosticoIA | null>;
}

/** Los KPIs del encabezado se calculan sobre la última hora de operación. */
const VENTANA_KPI_MS = 60 * 60 * 1000;

@Component({
  selector: 'app-sensor-stats-dialog',
  standalone: true,
  imports: [CommonModule, MatDialogModule, MatIconModule, MatButtonModule, GraficoSensorComponent, SensorKpisComponent],
  templateUrl: './sensor-stats-dialog.component.html'
})
export class SensorStatsDialogComponent {
  readonly auth = inject(AuthService);
  readonly maint = inject(MaintenanceService);
  sensor!: SensorData;
  min = 0;
  max = 0;
  avg = 0;

  get maintInfo(): SensorMaintenanceRecord | undefined {
    return this.maint.sensores().find((m) => m.sensor_id === this.data.sensorId);
  }

  get aiData(): DiagnosticoIA | null {
    return this.data.aiSignal ? this.data.aiSignal() : null;
  }

  get accentColor(): string {
    return getAccentColor(this.data.sensorId);
  }

  constructor(
    public dialogRef: MatDialogRef<SensorStatsDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: SensorStatsData,
    private cdr: ChangeDetectorRef
  ) {
    effect(() => {
      const serie = this.data.serieSignal();
      const found = this.data.sensorSignal().find((s) => s.id === this.data.sensorId);
      if (!found) return;
      this.sensor = found;
      this.calcularMetricas(serie);
      this.cdr.detectChanges();
    });
  }

  private calcularMetricas(serie: readonly TelemetriaLog[]): void {
    if (serie.length === 0) return;
    const fin = serie[serie.length - 1].hora.getTime();
    const stats = calcularEstadisticas(extraerPuntos(serie, this.data.sensorId, fin - VENTANA_KPI_MS));
    this.min = stats.min;
    this.max = stats.max;
    this.avg = stats.promedio;
  }

  cerrar(): void {
    this.dialogRef.close();
  }
}
