import { Component, Input, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { FiltroSeveridad, TelemetriaLog } from '../../modelos/telemetria.model';
import { SensorData } from '../../../sensores/modelos/sensor.model';
import { AuthService } from '../../../../core/servicios/auth.service';
import { campoBackend } from '../../../sensores/componentes/grafico-sensor/grafico-datos.utils';

/** Filas máximas dibujadas en el DOM, aunque el filtro encuentre más coincidencias. */
export const FILAS_VISIBLES = 100;

/** Filtra en memoria por severidad y por sensor. Con un sensor elegido solo se listan sus anomalías. */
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

@Component({
  selector: 'app-telemetry-table',
  standalone: true,
  imports: [CommonModule, DatePipe, DecimalPipe, MatIconModule],
  templateUrl: './telemetry-table.component.html',
  styleUrl: './telemetry-table.component.css',
})
export class TelemetryTableComponent implements OnInit {
  readonly auth = inject(AuthService);

  private readonly logsSig = signal<readonly TelemetriaLog[]>([]);
  @Input({ required: true }) set logs(valor: readonly TelemetriaLog[]) {
    this.logsSig.set(valor);
  }
  @Input({ required: true }) totalMuestras = 0;
  @Input() sensores: SensorData[] = [];

  activeTab: 'logs' | 'inventario' = 'inventario';

  readonly severidad = signal<FiltroSeveridad>('todos');
  readonly sensorSeleccionado = signal<string>('todos');

  readonly coincidencias = computed(() => filtrarLogs(this.logsSig(), this.severidad(), this.sensorSeleccionado()));
  readonly filasVisibles = computed(() => this.coincidencias().slice(0, FILAS_VISIBLES));
  readonly hayFiltros = computed(() => this.severidad() !== 'todos' || this.sensorSeleccionado() !== 'todos');
  readonly totalAnalizadas = computed(() => this.logsSig().length);

  ngOnInit() {
    if (this.auth.isMantenimiento()) {
      this.activeTab = 'inventario';
    } else if (!this.auth.canViewMaintenance()) {
      this.activeTab = 'logs';
    }
  }

  setSeveridad(valor: FiltroSeveridad): void {
    this.severidad.set(valor);
  }

  setSensor(id: string): void {
    this.sensorSeleccionado.set(id);
  }

  limpiarFiltros(): void {
    this.severidad.set('todos');
    this.sensorSeleccionado.set('todos');
  }
}
