import { Component, Input, ElementRef, ViewChild, signal, inject } from '@angular/core';
import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatChipsModule } from '@angular/material/chips';
import { TelemetryStateService } from '../../../../core/servicios/telemetry-state.service';

/**
 * Componente de visualización de cámara en tiempo real (HU-46, HU-47, HU-48).
 * Incluye transmisión simulada de la estación de filtrado cuando no hay cámara IP física conectada.
 */
@Component({
  selector: 'app-camera-feed',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    DecimalPipe,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatChipsModule,
  ],
  templateUrl: './camera-feed.component.html'
})
export class CameraFeedComponent {
  @ViewChild('camContainer') camContainer?: ElementRef<HTMLElement>;
  @Input() streamUrl: string = '';
  @Input() titulo: string = 'Cámara en Vivo';

  readonly telemetry = inject(TelemetryStateService);
  readonly enVivo = signal<boolean>(true);
  readonly recargando = signal<boolean>(false);
  readonly streamActual = signal<string>('');
  readonly estacionActiva = signal<'apacheta' | 'unsch'>('apacheta');
  readonly horaActual = signal<Date>(new Date());

  private relojTimer?: ReturnType<typeof setInterval>;

  ngOnInit(): void {
    this.streamActual.set(this.streamUrl);
    this.relojTimer = setInterval(() => this.horaActual.set(new Date()), 1000);
  }

  ngOnDestroy(): void {
    if (this.relojTimer) clearInterval(this.relojTimer);
  }

  ngOnChanges(): void {
    this.streamActual.set(this.streamUrl);
  }

  cambiarEstacion(est: 'apacheta' | 'unsch'): void {
    this.estacionActiva.set(est);
    this.recargarStream();
  }

  recargarStream(): void {
    this.recargando.set(true);
    setTimeout(() => {
      this.recargando.set(false);
    }, 350);
  }

  maximizarCamara(): void {
    const el = this.camContainer?.nativeElement;
    if (!el || typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      el.requestFullscreen().catch(() => undefined);
    } else {
      document.exitFullscreen().catch(() => undefined);
    }
  }
}
