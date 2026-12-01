import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { TelemetryStateService } from './telemetry-state.service';

/** Acuse de recibo de una alerta (Acknowledge) registrado por un operador (HU-12 y HU-62). */
export interface AcuseAlerta {
  firma: string;
  usuario: string;
  hora: Date;
  nota?: string;
}

/**
 * Gestión de alertas del Centro de Notificaciones con soporte de alerta acústica (HU-61)
 * y registro de notas correctivas en bitácora de atención (HU-62).
 */
@Injectable({ providedIn: 'root' })
export class AlertasService {
  private readonly telemetry = inject(TelemetryStateService);
  private readonly auth = inject(AuthService);

  private readonly acuse = signal<AcuseAlerta | null>(null);
  readonly sonidoHabilitado = signal<boolean>(true);
  readonly historialAcuses = signal<AcuseAlerta[]>([]);

  private ultimoSonidoMs = 0;

  readonly diagnostico = this.telemetry.aiDiagnostic;
  readonly activa = computed(() => this.diagnostico()?.is_anomaly === true);
  readonly sensoresAfectados = computed(() => this.diagnostico()?.anomalous_sensors ?? []);

  readonly firmaActual = computed(() => [...this.sensoresAfectados()].sort().join('|') || 'ml');

  readonly reconocida = computed(() => this.activa() && this.acuse()?.firma === this.firmaActual());
  /** Verdadero cuando hay una anomalía vigente que ningún operador ha reconocido. */
  readonly pendiente = computed(() => this.activa() && !this.reconocida());
  readonly acuseVigente = computed(() => (this.reconocida() ? this.acuse() : null));

  constructor() {
    effect(() => {
      const esPendiente = this.pendiente();
      const sonidoActivo = this.sonidoHabilitado();
      if (esPendiente && sonidoActivo) {
        const ahora = Date.now();
        if (ahora - this.ultimoSonidoMs > 4500) {
          this.ultimoSonidoMs = ahora;
          this.emitirAlertaSonora();
        }
      }
    });
  }

  toggleSonido(): void {
    this.sonidoHabilitado.update((v) => !v);
  }

  reconocer(notaTecnica?: string): void {
    if (!this.activa()) return;
    const usuario = this.auth.currentUser()?.username ?? 'supervisor';
    const nuevoAcuse: AcuseAlerta = {
      firma: this.firmaActual(),
      usuario,
      hora: new Date(),
      nota: (notaTecnica || '').trim() || 'Inspección y ajuste operativo de parámetros en planta.',
    };
    this.acuse.set(nuevoAcuse);
    this.historialAcuses.update((prev) => [nuevoAcuse, ...prev].slice(0, 15));
  }

  private emitirAlertaSonora(): void {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(660, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.32);
    } catch {
      // Navegador bloqueó autoplay antes de interacción del usuario
    }
  }
}
