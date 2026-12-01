import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatMenuModule } from '@angular/material/menu';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { SettingsMenuComponent } from './components/settings-menu.component';
import { SamplingMenuComponent } from './components/sampling-menu.component';
import { NotificationMenuComponent } from './components/notification-menu.component';
import { EstadoRed, SaludRed } from '../../domains/telemetria/modelos/telemetria.model';
import { RangoExportacion } from '../../core/estado/resumen-reporte';

interface PresentacionRed {
  texto: string;
  contenedor: string;
  punto: string;
}

const PRESENTACION_RED: Readonly<Record<EstadoRed, PresentacionRed>> = {
  online: { texto: 'En línea', contenedor: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300', punto: 'bg-emerald-400 animate-pulse' },
  degradado: { texto: 'Degradado', contenedor: 'border-amber-500/30 bg-amber-500/10 text-amber-300', punto: 'bg-amber-400' },
  offline: { texto: 'Sin enlace', contenedor: 'border-red-500/30 bg-red-500/10 text-red-300', punto: 'bg-red-500 animate-pulse' },
  conectando: { texto: 'Conectando…', contenedor: 'border-white/10 bg-white/5 text-white/60', punto: 'bg-white/40 animate-pulse' },
};

@Component({
  selector: 'app-dashboard-header',
  standalone: true,
  imports: [CommonModule, MatMenuModule, MatIconModule, MatButtonModule, SettingsMenuComponent, SamplingMenuComponent, NotificationMenuComponent],
  templateUrl: './dashboard-header.component.html',
})
export class DashboardHeaderComponent {
  @Input() conectado = false;
  @Input() saludRed: SaludRed = { estado: 'conectando', latenciaMs: null, segundosSinDatos: null };
  @Input() intervaloMs = 5000;
  @Input() apiUrl = '';

  @Output() intervaloCambiado = new EventEmitter<number>();
  @Output() exportar = new EventEmitter<RangoExportacion>();
  @Output() exportarPDF = new EventEmitter<RangoExportacion>();
  @Output() apiSubmit = new EventEmitter<string>();

  esPantallaCompleta = false;

  togglePantallaCompleta(): void {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => {
        this.esPantallaCompleta = true;
      }).catch(() => undefined);
    } else {
      document.exitFullscreen().then(() => {
        this.esPantallaCompleta = false;
      }).catch(() => undefined);
    }
  }

  get presentacionRed(): PresentacionRed {
    return PRESENTACION_RED[this.saludRed.estado];
  }

  get detalleRed(): string {
    const { estado, latenciaMs, segundosSinDatos } = this.saludRed;
    if (estado === 'online') return latenciaMs !== null ? `${latenciaMs} ms` : '';
    if (estado === 'degradado') {
      return segundosSinDatos !== null && segundosSinDatos > 30 ? `sin datos ${segundosSinDatos}s` : `${latenciaMs} ms`;
    }
    return '';
  }

  get tituloRed(): string {
    const { latenciaMs, segundosSinDatos } = this.saludRed;
    const lat = latenciaMs !== null ? `Latencia HTTP: ${latenciaMs} ms` : 'Latencia HTTP: sin medición';
    const paq = segundosSinDatos !== null ? ` · Último paquete hace ${segundosSinDatos} s` : '';
    return `${lat}${paq} · Consulta cada ${this.intervaloMs / 1000} s`;
  }
}
