import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, tap } from 'rxjs/operators';
import { of, throwError } from 'rxjs';
import { TelemetryStateService } from './telemetry-state.service';

export type RolUsuario = 'analizador' | 'mantenimiento';

interface CredencialLocal {
  password: string;
  role: RolUsuario;
  displayName: string;
}

const USUARIOS_LOCALES: Readonly<Record<string, CredencialLocal>> = {
  analizador: { password: 'analizador123', role: 'analizador', displayName: 'Analizador de Calidad' },
  supervisor: { password: 'admin123', role: 'analizador', displayName: 'Analizador de Calidad' },
  mantenimiento: { password: 'mantenimiento123', role: 'mantenimiento', displayName: 'Técnico de Mantenimiento' },
};

function normalizarRol(role: string | null | undefined): RolUsuario {
  return role === 'mantenimiento' ? 'mantenimiento' : 'analizador';
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly telemetryState = inject(TelemetryStateService);

  readonly currentUser = signal<{ username: string; role: RolUsuario } | null>(null);

  readonly isAnalizador = computed(() => this.currentUser()?.role === 'analizador');
  readonly isMantenimiento = computed(() => this.currentUser()?.role === 'mantenimiento');
  /** Compatibilidad con controles de supervisión existentes */
  readonly isSupervisor = computed(() => this.currentUser()?.role === 'analizador');
  readonly canViewMaintenance = computed(() => this.currentUser()?.role === 'mantenimiento');
  readonly roleLabel = computed(() =>
    this.currentUser()?.role === 'mantenimiento' ? 'Mantenimiento' : 'Analizador'
  );

  constructor() {
    this.checkToken();
  }

  private checkToken() {
    if (typeof localStorage !== 'undefined') {
      const token = localStorage.getItem('token');
      const role = localStorage.getItem('role');
      const username = localStorage.getItem('username');
      if (token && role && username) {
        this.currentUser.set({ username, role: normalizarRol(role) });
      }
    }
  }

  private guardarSesion(token: string, username: string, role: RolUsuario): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('token', token);
      localStorage.setItem('role', role);
      localStorage.setItem('username', username);
    }
    this.currentUser.set({ username, role });
  }

  login(username: string, password: string) {
    const userKey = username.trim().toLowerCase();
    const localMatch = USUARIOS_LOCALES[userKey];

    // Si estamos en modo simulación local, autenticar de inmediato contra los perfiles locales
    if (this.telemetryState.modoSimulacion() && localMatch) {
      if (localMatch.password === password) {
        this.guardarSesion(`local-${localMatch.role}-${Date.now()}`, userKey, localMatch.role);
        return of({ access_token: 'local', username: userKey, role: localMatch.role });
      }
      return throwError(() => new Error('Contraseña incorrecta para el usuario ingresado.'));
    }

    return this.http.post<any>(`${this.telemetryState.apiUrl()}/api/auth/login`, { username: userKey, password })
      .pipe(
        tap(res => {
          this.guardarSesion(res.access_token, res.username, normalizarRol(res.role));
        }),
        catchError(err => {
          // Respaldo automático si el servidor backend no responde (sin conexión)
          if (localMatch && localMatch.password === password) {
            this.guardarSesion(`offline-${localMatch.role}-${Date.now()}`, userKey, localMatch.role);
            return of({ access_token: 'offline', username: userKey, role: localMatch.role });
          }
          return throwError(() => new Error(err.error?.detail || 'Usuario o contraseña incorrectos.'));
        })
      );
  }

  logout() {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('role');
      localStorage.removeItem('username');
      this.currentUser.set(null);
      this.router.navigate(['/login']);
    }
  }

  isLoggedIn(): boolean {
    return this.currentUser() !== null;
  }
}
