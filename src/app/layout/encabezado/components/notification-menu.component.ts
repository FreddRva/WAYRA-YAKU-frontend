import { Component, ElementRef, HostListener, inject } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { AlertasService } from '../../../core/servicios/alertas.service';

@Component({
  selector: 'app-notification-menu',
  standalone: true,
  imports: [CommonModule, DatePipe, FormsModule, LucideAngularModule],
  template: `
    <div class="relative">
      <button
        (click)="toggleMenu($event)"
        aria-label="Centro de notificaciones"
        class="w-10 h-10 flex items-center justify-center rounded-lg bg-transparent hover:bg-white/10 transition-all outline-none"
        [ngClass]="alertas.pendiente() ? 'text-red-400 animate-pulse' : alertas.reconocida() ? 'text-amber-300' : 'text-white/70 hover:text-white'"
      >
        <lucide-icon name="bell" class="w-5 h-5"></lucide-icon>
      </button>

      @if (alertas.activa()) {
        <span
          class="absolute top-0 right-0 flex items-center justify-center min-w-[14px] h-[14px] text-white font-mono text-[9px] font-bold rounded-full border border-[#0a0a0a]"
          [ngClass]="alertas.pendiente() ? 'bg-red-500' : 'bg-amber-500'"
        >{{ alertas.pendiente() ? '!' : '✓' }}</span>
      }

      @if (menuOpen) {
        <div
          class="absolute right-0 top-12 w-[350px] bg-[#0a0a0a] rounded-2xl border border-white/10 shadow-[0_10px_40px_rgba(0,0,0,0.8)] z-50 p-3.5 flex flex-col origin-top-right animate-in fade-in zoom-in-95 duration-200"
          (click)="evitarCierre($event)"
        >
          <div class="flex items-center justify-between mb-3 p-1">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center border shadow-sm"
                   [ngClass]="alertas.pendiente() ? 'bg-red-500/10 border-red-500/30' : 'bg-white/5 border-white/10'">
                <lucide-icon name="bell" class="w-5 h-5" [ngClass]="alertas.pendiente() ? 'text-red-400' : 'text-slate-300'"></lucide-icon>
              </div>
              <div class="flex flex-col">
                <span class="text-[15px] font-bold leading-tight text-white tracking-tight">Alertas Operativas</span>
                <span class="text-[11px] font-medium text-white/50 leading-tight">Registro y confirmación de eventos</span>
              </div>
            </div>
            <button type="button" (click)="alertas.toggleSonido()"
              class="text-[10px] font-mono px-2.5 py-1 rounded-lg border transition-colors cursor-pointer"
              [ngClass]="alertas.sonidoHabilitado() ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-white/5 border-white/10 text-white/40'">
              {{ alertas.sonidoHabilitado() ? 'Sonido ON' : 'Silenciado' }}
            </button>
          </div>

          <div class="h-px w-full bg-white/10 mb-3"></div>

          <div class="flex flex-col gap-2 max-h-[340px] overflow-y-auto pr-1 custom-scrollbar">
            @if (alertas.activa()) {
              <div class="p-3 border rounded-xl flex items-start gap-3"
                   [ngClass]="alertas.reconocida() ? 'bg-amber-500/10 border-amber-500/30' : 'bg-red-500/10 border-red-500/30'">
                <lucide-icon name="zap" class="w-5 h-5 shrink-0 mt-0.5" [ngClass]="alertas.reconocida() ? 'text-amber-300' : 'text-red-400'"></lucide-icon>
                <div class="flex flex-col w-full">
                  <span class="text-[13px] font-bold" [ngClass]="alertas.reconocida() ? 'text-amber-300' : 'text-red-400'">
                    {{ alertas.reconocida() ? 'Evento reconocido · en atención' : 'Lectura fuera de rango operativo' }}
                  </span>
                  <span class="text-[11px] text-white/70 mt-1 leading-tight">
                    Se detectaron variaciones fuera de los límites normales en:
                  </span>
                  <div class="flex flex-wrap gap-1 mt-2">
                    @for (s of alertas.sensoresAfectados(); track s) {
                      <span class="text-[9px] px-1.5 py-0.5 rounded border border-red-500/30 bg-red-500/20 text-red-300 font-mono">{{ s | uppercase }}</span>
                    }
                  </div>

                  @if (alertas.acuseVigente(); as acuse) {
                    <div class="mt-3 p-2.5 rounded-lg bg-black/40 border border-amber-500/20 flex flex-col gap-1">
                      <span class="text-[10px] font-mono text-amber-300 font-bold">
                        Confirmada por {{ acuse.usuario }} · {{ acuse.hora | date:'HH:mm:ss' }}
                      </span>
                      @if (acuse.nota) {
                        <span class="text-[11px] text-white/80 italic">"{{ acuse.nota }}"</span>
                      }
                    </div>
                  } @else {
                    <div class="mt-3 flex flex-col gap-2">
                      <input
                        type="text"
                        [(ngModel)]="notaCorrectiva"
                        placeholder="Acción correctiva realizada..."
                        class="w-full px-2.5 py-1.5 rounded-lg bg-black/60 border border-white/15 text-[11px] text-white placeholder:text-white/35 outline-none focus:border-red-400"
                      />
                      <button type="button" (click)="reconocer()"
                        class="w-full h-8 rounded-lg bg-red-500/25 text-red-200 text-[11px] font-bold border border-red-500/40 hover:bg-red-500/35 transition-colors cursor-pointer outline-none">
                        Confirmar Alerta y Guardar Nota
                      </button>
                    </div>
                  }
                </div>
              </div>
            } @else {
              <div class="p-4 flex flex-col items-center justify-center text-center opacity-70">
                <lucide-icon name="check" class="w-8 h-8 text-emerald-400 mb-2"></lucide-icon>
                <span class="text-[12px] font-bold text-white">Operación Normal</span>
                <span class="text-[10px] text-white/60">Todos los parámetros se encuentran dentro del rango nominal.</span>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `
})
export class NotificationMenuComponent {
  readonly alertas = inject(AlertasService);
  private readonly eRef = inject(ElementRef);

  menuOpen = false;
  notaCorrectiva = '';

  @HostListener('document:click', ['$event'])
  clickout(event: Event): void {
    if (!this.eRef.nativeElement.contains(event.target)) this.menuOpen = false;
  }

  toggleMenu(event: Event): void {
    event.stopPropagation();
    this.menuOpen = !this.menuOpen;
  }

  evitarCierre(event: Event): void {
    event.stopPropagation();
  }

  reconocer(): void {
    this.alertas.reconocer(this.notaCorrectiva);
    this.notaCorrectiva = '';
  }
}
