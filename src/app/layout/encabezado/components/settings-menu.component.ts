import { Component, Input, Output, EventEmitter, ElementRef, HostListener, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { LucideAngularModule } from 'lucide-angular';
import { AuthService } from '../../../core/servicios/auth.service';
import { ThemeService } from '../../../core/servicios/theme.service';
import { TelemetryStateService } from '../../../core/servicios/telemetry-state.service';
import { AlertasService } from '../../../core/servicios/alertas.service';
import { RANGOS_EXPORTACION, RangoExportacion } from '../../../core/estado/resumen-reporte';

@Component({
  selector: 'app-settings-menu',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  template: `
    <div class="relative">
      <button 
        (click)="toggleMenu($event)"
        aria-label="Menú de configuración" 
        class="w-10 h-10 flex items-center justify-center rounded-lg bg-transparent hover:bg-white/10 text-white/70 hover:text-white transition-all cursor-pointer outline-none"
      >
        <lucide-icon name="settings" class="w-5 h-5"></lucide-icon>
      </button>

      <div *ngIf="menuOpen"
        class="absolute right-0 top-14 w-[315px] bg-[#0a0a0a] rounded-2xl border border-white/10 shadow-[0_10px_40px_rgba(0,0,0,0.8)] z-50 p-3.5 flex flex-col origin-top-right animate-in fade-in zoom-in-95 duration-200"
        (click)="evitarCierre($event)"
      >
        <!-- Encabezado Menú -->
        <div class="flex items-center gap-3 mb-3 p-1">
          <div class="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center bg-white/5 border border-white/10 shadow-sm relative overflow-hidden">
            <div class="absolute inset-0 opacity-20 bg-slate-400 blur-md"></div>
            <lucide-icon name="settings" class="w-5 h-5 text-slate-300 relative z-10"></lucide-icon>
          </div>
          <div class="flex flex-col">
            <span class="text-[15px] font-extrabold leading-tight text-white tracking-tight">Ajustes</span>
            <span class="text-[11px] font-medium text-white/50 leading-tight">Gestión y parámetros del sistema</span>
          </div>
        </div>

        <!-- Usuario Activo (HU-06) -->
        <div *ngIf="authService.currentUser() as user" class="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between mb-3">
          <div class="flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center">
              <lucide-icon name="user" class="w-4 h-4"></lucide-icon>
            </div>
            <div class="flex flex-col">
              <span class="text-[12px] font-bold text-white capitalize leading-tight">{{ user.username }}</span>
              <span class="text-[10px] font-mono text-blue-400 uppercase tracking-wider">{{ user.role }}</span>
            </div>
          </div>
          <span class="text-[9px] font-mono px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-300 border border-blue-500/20">ACTIVO</span>
        </div>

        <!-- Fuente de Telemetría -->
        <div class="flex flex-col gap-1.5 mb-2.5">
          <span class="text-[10px] font-bold text-white/40 uppercase tracking-widest px-1">Fuente de Datos</span>
          <button (click)="telemetry.toggleModoSimulacion()" type="button"
            class="w-full h-10 rounded-xl flex items-center justify-between px-3 border transition-colors cursor-pointer outline-none"
            [ngClass]="telemetry.modoSimulacion() ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-sky-500/10 border-sky-500/30 text-sky-300'">
            <span class="text-[12px] font-semibold">
              {{ telemetry.modoSimulacion() ? '● Datos de Planta (Local)' : '● Servidor de Planta' }}
            </span>
            <span class="text-[10px] font-mono px-2 py-0.5 rounded bg-black/40">
              {{ telemetry.modoSimulacion() ? 'LOCAL' : 'RED' }}
            </span>
          </button>
        </div>

        <!-- Endpoint Backend -->
        <div class="flex flex-col gap-1 mb-2.5">
          <span class="text-[10px] font-bold text-white/40 uppercase tracking-widest px-1">Servidor de Telemetría</span>
          <div class="flex items-center gap-1.5">
            <input type="text" [(ngModel)]="urlInput" placeholder="http://localhost:8001"
              class="flex-1 h-8 px-2.5 rounded-lg bg-black/60 border border-white/10 text-[11px] font-mono text-white/90 outline-none focus:border-sky-500/50" />
            <button type="button" (click)="guardarUrlApi()"
              class="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white transition-colors cursor-pointer">
              Guardar
            </button>
          </div>
        </div>

        <!-- Tema y Alarma -->
        <div class="grid grid-cols-2 gap-1.5 mb-2.5">
          <button (click)="toggleTema()" type="button"
            class="h-9 bg-white/5 text-white rounded-xl flex items-center justify-center gap-1.5 px-2 hover:bg-white/10 transition-colors border border-white/10 cursor-pointer outline-none">
            <lucide-icon [name]="themeService.tema() === 'dark' ? 'moon' : 'sun'" class="w-4 h-4 text-amber-400"></lucide-icon>
            <span class="text-[11px] font-bold">{{ themeService.tema() === 'dark' ? 'Oscuro' : 'Claro' }}</span>
          </button>

          <button (click)="alertas.toggleSonido()" type="button"
            class="h-9 rounded-xl flex items-center justify-center gap-1.5 px-2 transition-colors border cursor-pointer outline-none"
            [ngClass]="alertas.sonidoHabilitado() ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-white/5 border-white/10 text-white/50'">
            <span class="text-[11px] font-bold">{{ alertas.sonidoHabilitado() ? 'Alarma ON' : 'Alarma OFF' }}</span>
          </button>
        </div>

        <div class="h-px w-full bg-white/10 mb-2.5"></div>

        <!-- Rango de exportación -->
        <div class="flex flex-col gap-1.5 mb-2">
          <span class="text-[10px] font-bold text-white/40 uppercase tracking-widest px-1">Rango del reporte</span>
          <div class="grid grid-cols-3 gap-1 bg-black/40 border border-white/5 rounded-xl p-1" role="group" aria-label="Rango del reporte">
            <button *ngFor="let r of rangos" type="button" (click)="rango = r.id" [title]="r.titulo"
              class="text-[11px] font-bold font-mono py-1.5 rounded-lg transition-colors cursor-pointer outline-none"
              [ngClass]="rango === r.id ? 'bg-white text-black' : 'text-white/50 hover:text-white hover:bg-white/10'">
              {{ r.etiqueta }}
            </button>
          </div>
        </div>

        <!-- Exportar PDF -->
        <div class="flex flex-col mb-2">
          <button (click)="ejecutarExportarPDF()" class="w-full h-10 bg-white/5 text-white rounded-xl flex items-center justify-center gap-2 hover:bg-white/10 transition-colors shadow-sm border border-white/10 cursor-pointer outline-none">
            <lucide-icon name="file-text" class="w-4 h-4 text-white/70"></lucide-icon>
            <span class="text-[13px] font-semibold tracking-wide">Exportar Reporte PDF</span>
          </button>
        </div>

        <!-- Exportar CSV (HU-14) -->
        <div class="flex flex-col mb-2">
          <button (click)="ejecutarExportarCSV()" class="w-full h-10 bg-white/5 text-white rounded-xl flex items-center justify-center gap-2 hover:bg-white/10 transition-colors shadow-sm border border-white/10 cursor-pointer outline-none">
            <lucide-icon name="download-cloud" class="w-4 h-4 text-white/70"></lucide-icon>
            <span class="text-[13px] font-bold tracking-wide">Exportar CSV (Excel)</span>
          </button>
        </div>

        <div class="h-px w-full bg-white/10 my-2"></div>

        <!-- Cerrar Sesión (HU-04) -->
        <div class="flex flex-col">
          <button (click)="cerrarSesion()" class="w-full h-10 bg-red-500/10 text-red-400 rounded-xl flex items-center justify-center gap-2 hover:bg-red-500/20 transition-colors border border-red-500/20 cursor-pointer outline-none">
            <lucide-icon name="log-out" class="w-4 h-4 text-red-400"></lucide-icon>
            <span class="text-[13px] font-bold tracking-wide">Cerrar Sesión</span>
          </button>
        </div>
      </div>
    </div>
  `
})
export class SettingsMenuComponent {
  @Input() conectado: boolean = false;
  @Output() exportar = new EventEmitter<RangoExportacion>();
  @Output() exportarPDF = new EventEmitter<RangoExportacion>();

  readonly authService = inject(AuthService);
  readonly themeService = inject(ThemeService);
  readonly telemetry = inject(TelemetryStateService);
  readonly alertas = inject(AlertasService);
  readonly rangos = RANGOS_EXPORTACION;
  rango: RangoExportacion = '8h';
  menuOpen = false;
  urlInput = '';

  constructor(private eRef: ElementRef) {
    this.urlInput = this.telemetry.apiUrl();
  }

  @HostListener('document:click', ['$event'])
  clickout(event: Event) {
    if (!this.eRef.nativeElement.contains(event.target)) {
      this.menuOpen = false;
    }
  }

  toggleMenu(event: Event) {
    event.stopPropagation();
    this.urlInput = this.telemetry.apiUrl();
    this.menuOpen = !this.menuOpen;
  }

  evitarCierre(event: Event) {
    event.stopPropagation();
  }

  guardarUrlApi() {
    if (this.urlInput.trim()) {
      this.telemetry.setApiUrl(this.urlInput.trim());
    }
  }

  toggleTema() {
    this.themeService.toggleTema();
  }

  ejecutarExportarCSV() {
    this.exportar.emit(this.rango);
    this.menuOpen = false;
  }

  ejecutarExportarPDF() {
    this.exportarPDF.emit(this.rango);
    this.menuOpen = false;
  }

  cerrarSesion() {
    this.menuOpen = false;
    this.authService.logout();
  }
}
