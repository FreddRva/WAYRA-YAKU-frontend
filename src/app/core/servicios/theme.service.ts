import { Injectable, signal, effect } from '@angular/core';

export type Tema = 'dark' | 'light';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  readonly tema = signal<Tema>(this.obtenerTemaInicial());

  constructor() {
    effect(() => {
      const t = this.tema();
      if (typeof document !== 'undefined') {
        const root = document.documentElement;
        if (t === 'light') {
          root.classList.add('light-theme');
          root.classList.remove('dark-theme');
        } else {
          root.classList.add('dark-theme');
          root.classList.remove('light-theme');
        }
        localStorage.setItem('wayra_tema', t);
      }
    });
  }

  toggleTema(): void {
    this.tema.update((actual) => (actual === 'dark' ? 'light' : 'dark'));
  }

  setTema(nuevo: Tema): void {
    this.tema.set(nuevo);
  }

  private obtenerTemaInicial(): Tema {
    if (typeof localStorage !== 'undefined') {
      const guardado = localStorage.getItem('wayra_tema') as Tema | null;
      if (guardado === 'light' || guardado === 'dark') return guardado;
    }
    return 'dark';
  }
}

