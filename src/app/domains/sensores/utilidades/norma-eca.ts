/** Límites de referencia del agua para consumo humano (Perú). */
export interface LimiteNormativo {
  min?: number;
  max?: number;
  etiqueta: string;
}

export type EvaluacionNorma = 'cumple' | 'excede' | 'sin-norma';

/**
 * ECA-Agua Cat. 1-A1 (D.S. N.º 004-2017-MINAM) y LMP de calidad de agua para consumo
 * humano (D.S. N.º 031-2010-SA): pH 6.5–8.5, turbidez ≤ 5 UNT, sólidos disueltos ≤ 1000 mg/L.
 */
export const NORMA_ECA: Readonly<Record<string, LimiteNormativo>> = {
  ph: { min: 6.5, max: 8.5, etiqueta: 'ECA pH 6.5 – 8.5' },
  turbidez: { max: 5, etiqueta: 'LMP Turbidez 5 NTU' },
  tds: { max: 1000, etiqueta: 'LMP TDS 1000 ppm' },
};

export function limiteNormativo(sensorId: string): LimiteNormativo | null {
  return NORMA_ECA[sensorId] ?? null;
}

export function evaluarNorma(sensorId: string, valor: number): EvaluacionNorma {
  const limite = limiteNormativo(sensorId);
  if (!limite) return 'sin-norma';
  const bajo = limite.min !== undefined && valor < limite.min;
  const alto = limite.max !== undefined && valor > limite.max;
  return bajo || alto ? 'excede' : 'cumple';
}

