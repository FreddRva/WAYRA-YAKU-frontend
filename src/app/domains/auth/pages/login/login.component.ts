import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../../core/servicios/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="min-h-screen w-full flex items-center justify-center relative overflow-hidden font-sans bg-[#0b0f14] px-4">
      
      <!-- Fondo discreto institucional -->
      <div 
        class="absolute inset-0 z-0 bg-no-repeat bg-center bg-[length:55%] opacity-[0.04]" 
        style="background-image: url('/Escudo.png');"
      ></div>

      <!-- Tarjeta limpia de acceso industrial -->
      <div class="relative z-10 w-full max-w-[400px] p-8 rounded-2xl bg-[#11161d] border border-white/10 shadow-[0_24px_48px_rgba(0,0,0,0.65)]">
        
        <!-- Encabezado -->
        <div class="text-center mb-7">
          <div class="w-16 h-16 mx-auto flex items-center justify-center mb-4">
            <img src="/Escudo.png" alt="Escudo UNSCH" class="w-full h-full object-contain">
          </div>
          <h1 class="text-xl font-semibold text-slate-100 tracking-tight m-0">Wayra Yaku</h1>
          <p class="text-slate-400 text-xs font-mono uppercase tracking-widest mt-1.5 mb-0">
            Control de Calidad del Agua
          </p>
        </div>

        <!-- Formulario -->
        <form (ngSubmit)="onSubmit()" class="space-y-4">
          
          <div *ngIf="error()" class="p-3 rounded-lg bg-red-500/10 border border-red-500/25 text-red-300 text-xs text-center flex items-center justify-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
            {{ error() }}
          </div>

          <div class="space-y-1.5">
            <label class="text-[11px] font-medium text-slate-400 ml-0.5 uppercase tracking-wider block">Usuario</label>
            <div class="relative">
              <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-slate-500"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
              </div>
              <input 
                type="text" 
                [(ngModel)]="username" 
                name="username" 
                required
                class="w-full pl-9 pr-4 py-2.5 bg-[#0b0f14] border border-white/10 rounded-lg text-slate-100 placeholder-slate-600 focus:outline-none focus:border-sky-500 transition-colors text-sm"
                placeholder="analizador o mantenimiento"
              >
            </div>
          </div>

          <div class="space-y-1.5">
            <label class="text-[11px] font-medium text-slate-400 ml-0.5 uppercase tracking-wider block">Contraseña</label>
            <div class="relative">
              <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-slate-500"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
              </div>
              <input 
                type="password" 
                [(ngModel)]="password" 
                name="password" 
                required
                class="w-full pl-9 pr-4 py-2.5 bg-[#0b0f14] border border-white/10 rounded-lg text-slate-100 placeholder-slate-600 focus:outline-none focus:border-sky-500 transition-colors text-sm"
                placeholder="••••••••"
              >
            </div>
          </div>

          <button 
            type="submit" 
            [disabled]="loading()"
            class="w-full mt-2 py-2.5 px-4 bg-sky-600 hover:bg-sky-500 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center cursor-pointer"
          >
            <span *ngIf="!loading()">Ingresar al Sistema</span>
            <svg *ngIf="loading()" class="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
          </button>
        </form>

        <!-- Selector rápido de perfiles operativos -->
        <div class="mt-5 pt-5 border-t border-white/8">
          <span class="block text-[10px] font-mono uppercase tracking-widest text-slate-500 text-center mb-2.5">Perfiles de Acceso</span>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" (click)="seleccionarPerfil('analizador')"
              class="py-2 px-3 rounded-lg bg-[#0b0f14] hover:bg-white/[0.04] border border-white/10 text-left transition-colors cursor-pointer">
              <span class="block text-[11px] font-semibold text-slate-200">Analizador</span>
              <span class="block text-[10px] font-mono text-slate-500">Calidad y gráficas</span>
            </button>
            <button type="button" (click)="seleccionarPerfil('mantenimiento')"
              class="py-2 px-3 rounded-lg bg-[#0b0f14] hover:bg-white/[0.04] border border-white/10 text-left transition-colors cursor-pointer">
              <span class="block text-[11px] font-semibold text-slate-200">Mantenimiento</span>
              <span class="block text-[10px] font-mono text-slate-500">Sensores y vida útil</span>
            </button>
          </div>
        </div>
        
        <div class="mt-5 text-center">
          <p class="text-[10px] text-slate-500 font-mono tracking-wider m-0">
            Villa Automation S.A.C. · Estación Cachi-Apacheta / UNSCH
          </p>
        </div>
      </div>
    </div>
  `
})
export class LoginComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  username = '';
  password = '';
  
  loading = signal(false);
  error = signal('');

  seleccionarPerfil(perfil: 'analizador' | 'mantenimiento') {
    if (perfil === 'analizador') {
      this.username = 'analizador';
      this.password = 'analizador123';
    } else {
      this.username = 'mantenimiento';
      this.password = 'mantenimiento123';
    }
    this.error.set('');
  }

  onSubmit() {
    if (!this.username || !this.password) {
      this.error.set('Por favor, ingresa tus credenciales.');
      return;
    }

    this.loading.set(true);
    this.error.set('');

    this.authService.login(this.username, this.password).subscribe({
      next: () => {
        this.router.navigate(['/']); // Redirect to dashboard
      },
      error: (err: any) => {
        this.error.set(err.message);
        this.loading.set(false);
      }
    });
  }
}
