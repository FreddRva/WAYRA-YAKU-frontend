import {
  Component,
  OnDestroy,
  ElementRef,
  ViewChild,
  AfterViewInit,
  NgZone,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import * as L from 'leaflet';
import { CameraFeedComponent } from '../../../procesos/componentes/camera-feed/camera-feed.component';

@Component({
  selector: 'app-mapa-nodos',
  standalone: true,
  imports: [CommonModule, MatIconModule, CameraFeedComponent],
  template: `
    <div
      class="relative w-full h-full min-h-[340px] flex flex-col bg-[#0b0f14] rounded-xl border border-white/10 overflow-hidden camera-surface"
    >
      <!-- Conmutador superior Mapa GIS vs Cámara en Vivo -->
      <div class="relative z-30 flex items-center justify-between gap-2 px-3 py-2 bg-[#11161d] border-b border-white/10">
        <div class="flex items-center gap-1 bg-[#0b0f14] p-0.5 rounded-lg border border-white/10 shrink-0">
          <button
            type="button"
            (click)="cerrarCamara()"
            class="px-2.5 py-1 rounded-md text-[10px] font-mono font-semibold uppercase whitespace-nowrap transition-colors cursor-pointer"
            [ngClass]="vistaActual === 'mapa' ? 'bg-slate-100 text-slate-900' : 'text-slate-400 hover:text-slate-100'"
          >
            Mapa GIS
          </button>
          <button
            type="button"
            (click)="abrirCamara()"
            class="px-2.5 py-1 rounded-md text-[10px] font-mono font-semibold uppercase whitespace-nowrap transition-colors cursor-pointer"
            [ngClass]="vistaActual === 'camara' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-slate-100'"
          >
            Cámara
          </button>
        </div>
        <span class="text-[10px] font-mono text-emerald-400 whitespace-nowrap shrink-0">4,330 m s.n.m.</span>
      </div>

      <!-- Vista Mapa Leaflet (HU-44) -->
      <div
        class="relative flex-1 w-full min-h-[290px] transition-all duration-500"
        [ngClass]="vistaActual === 'mapa' ? 'block' : 'hidden'"
      >
        <div #mapContainer class="absolute inset-0 w-full h-full z-0"></div>
      </div>

      <!-- Vista Cámara en Vivo (HU-46, HU-47, HU-48) -->
      @if (vistaActual === 'camara') {
        <div class="relative flex-1 w-full min-h-[290px] bg-[#030303] flex flex-col z-20">
          <app-camera-feed class="flex-1 w-full h-full [&>div]:rounded-none [&>div]:border-none"></app-camera-feed>
        </div>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        height: 100%;
      }
      .custom-node-marker {
        background: transparent;
        border: none;
      }
      ::ng-deep .leaflet-tile-pane {
        filter: invert(100%) hue-rotate(180deg) brightness(85%) contrast(110%) grayscale(20%);
      }
    `,
  ],
})
export class MapaNodosComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapContainer') mapContainer!: ElementRef;
  vistaActual: 'mapa' | 'camara' = 'mapa';
  private map: L.Map | undefined;

  constructor(private zone: NgZone) {}

  ngAfterViewInit() {
    const apachetaLat = -13.3500;
    const apachetaLng = -74.6800;
    const unschLat = -13.161041;
    const unschLng = -74.224673;

    this.map = L.map(this.mapContainer.nativeElement).setView([apachetaLat, apachetaLng], 10);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(this.map);

    const apachetaIcon = L.divIcon({
      className: 'custom-node-marker',
      html: `
        <div class="relative flex items-center justify-center cursor-pointer group" style="width: 44px; height: 44px;">
          <div class="absolute w-12 h-12 rounded-full border-2 border-emerald-400 opacity-60 animate-ping"></div>
          <div class="w-10 h-10 rounded-full flex items-center justify-center border-2 border-white shadow-[0_0_20px_rgba(16,185,129,0.9)] bg-emerald-500 text-white group-hover:scale-110 transition-transform">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
          </div>
          <div class="absolute top-12 mt-1 bg-[#0a0a0a]/95 border border-emerald-500/50 px-2.5 py-1 rounded-lg text-center opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-[1000] shadow-xl pointer-events-none">
            <div class="text-[11px] font-bold text-white">Cabecera Cachi-Apacheta</div>
            <div class="text-[9px] text-emerald-400 font-mono">4,330 msnm • Telemetría</div>
          </div>
        </div>
      `,
      iconSize: [44, 44],
      iconAnchor: [22, 22],
    });

    const unschIcon = L.divIcon({
      className: 'custom-node-marker',
      html: `
        <div class="relative flex items-center justify-center cursor-pointer group" style="width: 40px; height: 40px;">
          <div class="w-9 h-9 rounded-full flex items-center justify-center border-2 border-blue-400/80 shadow-[0_0_15px_rgba(59,130,246,0.8)] bg-blue-600 text-white group-hover:scale-110 transition-transform">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3L1 9l11 6 9-4.91V17h2V9L12 3zM5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82z"/></svg>
          </div>
          <div class="absolute top-11 mt-1 bg-[#0a0a0a]/95 border border-blue-500/50 px-2.5 py-1 rounded-lg text-center opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-[1000] shadow-xl pointer-events-none">
            <div class="text-[11px] font-bold text-white">Campus UNSCH</div>
            <div class="text-[9px] text-blue-400 font-mono">Centro de Control</div>
          </div>
        </div>
      `,
      iconSize: [40, 40],
      iconAnchor: [20, 20],
    });

    const markerApacheta = L.marker([apachetaLat, apachetaLng], { icon: apachetaIcon }).addTo(this.map);
    const markerUnsch = L.marker([unschLat, unschLng], { icon: unschIcon }).addTo(this.map);

    L.polyline([[apachetaLat, apachetaLng], [unschLat, unschLng]], {
      color: '#10b981',
      weight: 2,
      dashArray: '6, 10',
      opacity: 0.7
    }).addTo(this.map);

    this.map.fitBounds([
      [apachetaLat, apachetaLng],
      [unschLat, unschLng]
    ], { padding: [35, 35] });

    markerApacheta.on('click', () => this.zone.run(() => this.abrirCamara()));
    markerUnsch.on('click', () => this.zone.run(() => this.abrirCamara()));
  }

  abrirCamara() {
    this.vistaActual = 'camara';
  }

  cerrarCamara() {
    this.vistaActual = 'mapa';
    setTimeout(() => this.map?.invalidateSize(), 100);
  }

  ngOnDestroy() {
    if (this.map) {
      this.map.remove();
    }
  }
}
