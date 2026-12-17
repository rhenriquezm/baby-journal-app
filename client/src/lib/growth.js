// Valores de referencia OMS 0–12 meses (P3, P50, P97), redondeados.
// Son aproximaciones para visualizar la tendencia; confirmar con las tablas oficiales OMS/Minsal antes de uso clínico.
const T = {
  weight: {
    m: { p3: [2.5, 3.4, 4.3, 5.0, 5.6, 6.0, 6.4, 6.7, 6.9, 7.1, 7.4, 7.6, 7.7], p50: [3.3, 4.5, 5.6, 6.4, 7.0, 7.5, 7.9, 8.3, 8.6, 8.9, 9.2, 9.4, 9.6], p97: [4.3, 5.7, 7.1, 8.0, 8.7, 9.3, 9.8, 10.2, 10.5, 10.9, 11.2, 11.5, 11.8] },
    f: { p3: [2.4, 3.2, 3.9, 4.5, 5.0, 5.4, 5.7, 6.0, 6.3, 6.5, 6.7, 6.9, 7.0], p50: [3.2, 4.2, 5.1, 5.8, 6.4, 6.9, 7.3, 7.6, 7.9, 8.2, 8.5, 8.7, 8.9], p97: [4.2, 5.4, 6.5, 7.4, 8.1, 8.7, 9.2, 9.6, 10.0, 10.4, 10.7, 11.0, 11.3] },
  },
  height: {
    m: { p3: [46.3, 51.1, 54.7, 57.6, 60.0, 61.9, 63.3, 64.8, 66.2, 67.5, 68.7, 69.9, 71.0], p50: [49.9, 54.7, 58.4, 61.4, 63.9, 65.9, 67.6, 69.2, 70.6, 72.0, 73.3, 74.5, 75.7], p97: [53.4, 58.4, 62.2, 65.3, 67.8, 69.9, 71.9, 73.5, 75.0, 76.5, 77.9, 79.2, 80.5] },
    f: { p3: [45.6, 50.0, 53.2, 55.8, 58.0, 59.9, 61.5, 62.7, 64.0, 65.3, 66.5, 67.7, 68.9], p50: [49.1, 53.7, 57.1, 59.8, 62.1, 64.0, 65.7, 67.3, 68.7, 70.1, 71.5, 72.8, 74.0], p97: [52.7, 57.4, 61.1, 64.0, 66.4, 68.5, 70.3, 72.0, 73.5, 75.0, 76.4, 77.8, 79.2] },
  },
  head: {
    m: { p3: [32.6, 35.6, 37.4, 38.7, 39.8, 40.7, 41.4, 42.0, 42.5, 42.9, 43.3, 43.6, 43.9], p50: [34.5, 37.3, 39.1, 40.5, 41.6, 42.6, 43.3, 44.0, 44.5, 45.0, 45.4, 45.8, 46.1], p97: [36.4, 39.1, 40.8, 42.2, 43.4, 44.4, 45.2, 45.8, 46.4, 46.9, 47.4, 47.8, 48.2] },
    f: { p3: [32.0, 34.6, 36.4, 37.7, 38.7, 39.5, 40.2, 40.8, 41.3, 41.7, 42.1, 42.4, 42.7], p50: [33.9, 36.5, 38.3, 39.5, 40.6, 41.5, 42.2, 42.8, 43.4, 43.8, 44.2, 44.6, 44.9], p97: [35.7, 38.3, 40.2, 41.5, 42.5, 43.5, 44.2, 44.9, 45.4, 45.9, 46.3, 46.7, 47.1] },
  },
};

export const METRICS = {
  weight: { key: 'weight_kg', label: 'Peso', unit: 'kg', title: 'Peso (kg)', short: 'Peso' },
  height: { key: 'height_cm', label: 'Talla', unit: 'cm', title: 'Talla (cm)', short: 'Talla' },
  head: { key: 'head_cm', label: 'Perímetro', unit: 'cm', title: 'Perímetro cefálico (cm)', short: 'Cabeza' },
};

const interp = (arr, m) => { const x = Math.min(Math.max(m, 0), 12), i = Math.min(Math.floor(x), 11); return arr[i] + (arr[i + 1] - arr[i]) * (x - i); };

export function reference(metric, sex, months) {
  const t = T[metric][sex === 'f' ? 'f' : 'm'];
  return { p3: interp(t.p3, months), p50: interp(t.p50, months), p97: interp(t.p97, months) };
}
export const curve = (metric, sex, key) => T[metric][sex === 'f' ? 'f' : 'm'][key];

export function status(metric, sex, months, value) {
  if (value == null) return '';
  const r = reference(metric, sex, months);
  if (months > 12.5) return '';
  if (value < r.p3) return 'Bajo P3';
  if (value > r.p97) return 'Sobre P97';
  const span = (r.p97 - r.p3) / 6; // ~ ±1/3 del rango ≈ P50
  return Math.abs(value - r.p50) <= span ? 'P50 aprox.' : 'Normal';
}
