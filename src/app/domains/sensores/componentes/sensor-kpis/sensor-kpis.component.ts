import { Component, Input } from '@angular/core';
import { CommonModule, DecimalPipe } from '@angular/common';

@Component({
  selector: 'app-sensor-kpis',
  standalone: true,
  imports: [CommonModule, DecimalPipe],
  styleUrl: './sensor-kpis.component.css',
  template: `
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
      
      <!-- ACTUAL -->
      <div class="relative bg-[#11161d] border border-white/8 rounded-xl px-4 py-3 flex flex-col gap-0.5 overflow-hidden">
        <div class="absolute top-0 left-0 w-1 h-full" style="background-color: var(--card-accent);"></div>
        <span class="font-mono text-[10px] font-semibold text-slate-400 uppercase tracking-wider pl-1.5">Lectura Actual</span>
        <div class="flex items-baseline gap-1.5 pl-1.5">
          <span class="font-mono text-2xl font-bold tracking-tight" style="color: var(--card-accent);">{{ valor | number:'1.1-2' }}</span>
          <span class="font-mono text-[11px] font-medium text-slate-400">{{ unidad }}</span>
        </div>
      </div>

      <!-- MÁXIMO -->
      <div class="relative bg-[#11161d] border border-white/8 rounded-xl px-4 py-3 flex flex-col gap-0.5 overflow-hidden">
        <span class="font-mono text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Máximo (1H)</span>
        <div class="flex items-baseline gap-1.5">
          <span class="font-mono text-xl font-bold text-slate-100">{{ max | number:'1.1-2' }}</span>
          <span class="font-mono text-[11px] font-medium text-slate-500">{{ unidad }}</span>
        </div>
      </div>

      <!-- MÍNIMO -->
      <div class="relative bg-[#11161d] border border-white/8 rounded-xl px-4 py-3 flex flex-col gap-0.5 overflow-hidden">
        <span class="font-mono text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Mínimo (1H)</span>
        <div class="flex items-baseline gap-1.5">
          <span class="font-mono text-xl font-bold text-slate-100">{{ min | number:'1.1-2' }}</span>
          <span class="font-mono text-[11px] font-medium text-slate-500">{{ unidad }}</span>
        </div>
      </div>

      <!-- PROMEDIO -->
      <div class="relative bg-[#11161d] border border-white/8 rounded-xl px-4 py-3 flex flex-col gap-0.5 overflow-hidden">
        <span class="font-mono text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Promedio (1H)</span>
        <div class="flex items-baseline gap-1.5">
          <span class="font-mono text-xl font-bold text-slate-100">{{ avg | number:'1.1-2' }}</span>
          <span class="font-mono text-[11px] font-medium text-slate-500">{{ unidad }}</span>
        </div>
      </div>

    </div>
  `
})
export class SensorKpisComponent {
  @Input({ required: true }) valor!: number;
  @Input({ required: true }) unidad!: string;
  @Input({ required: true }) max!: number;
  @Input({ required: true }) min!: number;
  @Input({ required: true }) avg!: number;
}
