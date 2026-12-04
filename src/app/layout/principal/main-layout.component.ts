import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { TelemetryStateService } from '../../core/servicios/telemetry-state.service';
import { AuthService } from '../../core/servicios/auth.service';
import { ReporteService } from '../../core/servicios/reporte.service';
import { RangoExportacion, construirResumen } from '../../core/estado/resumen-reporte';
import { DashboardHeaderComponent } from '../encabezado/dashboard-header.component';
import { FiltrationPhaseComponent } from '../../domains/procesos/componentes/filtration-phase/filtration-phase.component';
import { TelemetryTableComponent } from '../../domains/telemetria/componentes/telemetry-table/telemetry-table.component';
import { SensorStatsDialogComponent, SensorStatsData } from '../../domains/sensores/componentes/sensor-stats-dialog/sensor-stats-dialog.component';
import { SensorData } from '../../domains/sensores/modelos/sensor.model';
import { MapaNodosComponent } from '../../domains/telemetria/componentes/mapa-nodos/mapa-nodos.component';
import { MaintenanceDashboardComponent } from '../../domains/sensores/componentes/maintenance-dashboard/maintenance-dashboard.component';
import { PronosticoOperativoComponent } from '../../domains/telemetria/componentes/pronostico-operativo/pronostico-operativo.component';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [
    CommonModule,
    DashboardHeaderComponent,
    FiltrationPhaseComponent,
    TelemetryTableComponent,
    MatDialogModule,
    MatIconModule,
    MapaNodosComponent,
    MaintenanceDashboardComponent,
    PronosticoOperativoComponent
  ],
  templateUrl: './main-layout.component.html'
})
export class MainLayoutComponent implements OnInit, OnDestroy {
  public telemetry = inject(TelemetryStateService);
  public auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly reportes = inject(ReporteService);

  ngOnInit(): void {
    this.telemetry.iniciar();
  }

  ngOnDestroy(): void {
    this.telemetry.detener();
  }

  cambiarIntervalo(ms: number): void {
    this.telemetry.cambiarIntervalo(ms);
  }

  guardarApi(url: string): void {
    this.telemetry.setApiUrl(url);
  }

  exportarCSV(rango: RangoExportacion): void {
    const exportado = this.reportes.exportarCsv(this.telemetry.serieHistorica(), rango);
    if (!exportado) window.alert('No hay muestras registradas en el rango seleccionado.');
  }

  async exportarPDF(rango: RangoExportacion): Promise<void> {
    const resumen = construirResumen(
      this.telemetry.serieHistorica(),
      this.telemetry.sensores(),
      rango,
      this.auth.currentUser()?.username ?? 'operador',
      this.telemetry.saludRed(),
    );
    try {
      await this.reportes.exportarPdf(resumen, document.querySelector<HTMLElement>('main'));
    } catch (error) {
      console.error('No se pudo generar el reporte PDF', error);
    }
  }

  abrirEstadisticas(sensor: SensorData): void {
    const data: SensorStatsData = {
      sensorId: sensor.id,
      serieSignal: this.telemetry.serieHistorica,
      sensorSignal: this.telemetry.sensores,
      aiSignal: this.telemetry.aiDiagnostic,
    };
    this.dialog.open(SensorStatsDialogComponent, {
      data,
      panelClass: 'glass-dialog',
      width: '1280px',
      maxWidth: '96vw',
      height: 'min(860px, 92vh)',
      maxHeight: '94vh',
      backdropClass: 'menu-backdrop'
    });
  }
}
