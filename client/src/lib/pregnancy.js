// Cálculos del embarazo. Las fechas son "YYYY-MM-DD" sin zona horaria.
import { daysBetween, today } from './dates.js';

export const FULL = 280; // 40 semanas

export function gestation(due, at = today()) {
  const days = FULL - daysBetween(at, due);          // días de embarazo cumplidos
  const d = Math.max(0, days);
  const weeks = Math.floor(d / 7);
  return {
    days, weeks, extra: d % 7,
    left: daysBetween(at, due),                      // días que faltan para la fecha probable
    trimester: weeks < 14 ? 1 : weeks < 28 ? 2 : 3,
    pct: Math.min(1, Math.max(0, days / FULL)),
  };
}
export const weekOf = (due, day) => Math.floor(Math.max(0, FULL - daysBetween(day, due)) / 7);
export const TRIMESTER = {
  1: { name: 'Primer trimestre', range: 'semanas 1–13', text: 'Se forman los órganos principales. Es normal sentir cansancio, náuseas y mucho sueño.' },
  2: { name: 'Segundo trimestre', range: 'semanas 14–27', text: 'Suele ser la etapa más tranquila. Empiezas a notar los movimientos y se ve la pancita.' },
  3: { name: 'Tercer trimestre', range: 'semanas 28–40', text: 'Gana peso rápidamente y se prepara para nacer. Conviene tener el bolso listo.' },
};

// Tamaño aproximado por semana: [comparación, largo en cm, peso en g]. Son promedios orientativos.
const SIZES = {
  4: ['una semilla de amapola', 0.1, 0], 5: ['una semilla de sésamo', 0.2, 0], 6: ['una lenteja', 0.6, 0], 7: ['un arándano', 1.3, 1], 8: ['una frambuesa', 1.6, 1],
  9: ['una aceituna', 2.3, 2], 10: ['una ciruela', 3.1, 4], 11: ['un higo', 4.1, 7], 12: ['una lima', 5.4, 14], 13: ['una vaina de arvejas', 7.4, 23],
  14: ['un limón', 8.7, 43], 15: ['una manzana', 10.1, 70], 16: ['una palta', 11.6, 100], 17: ['una pera', 13, 140], 18: ['un pimentón', 14.2, 190],
  19: ['un mango', 15.3, 240], 20: ['un plátano', 25.6, 300], 21: ['una zanahoria grande', 26.7, 360], 22: ['una papaya pequeña', 27.8, 430], 23: ['un pomelo', 28.9, 500],
  24: ['un choclo', 30, 600], 25: ['una coliflor', 34.6, 660], 26: ['una lechuga', 35.6, 760], 27: ['un repollo', 36.6, 875], 28: ['una berenjena', 37.6, 1000],
  29: ['un zapallo italiano', 38.6, 1150], 30: ['un repollo grande', 39.9, 1320], 31: ['un coco', 41.1, 1500], 32: ['una jícama', 42.4, 1700], 33: ['una piña', 43.7, 1900],
  34: ['un melón', 45, 2100], 35: ['un melón grande', 46.2, 2400], 36: ['una lechuga romana', 47.4, 2600], 37: ['una acelga', 48.6, 2900], 38: ['un puerro', 49.8, 3100],
  39: ['una sandía pequeña', 50.7, 3300], 40: ['un zapallo', 51.2, 3500], 41: ['un zapallo', 51.7, 3600], 42: ['un zapallo', 52, 3700],
};
export function sizeOf(weeks) {
  const k = Math.min(42, weeks);
  const s = SIZES[k];
  return s ? { name: s[0], cm: s[1], g: s[2] } : null;
}
export const fmtG = (g) => g >= 1000 ? `${(g / 1000).toFixed(1).replace('.', ',')} kg` : g < 1 ? 'menos de 1 g' : `${g} g`;
export const fmtCm = (c) => `${String(c).replace('.', ',')} cm`;

export const VISIT_KINDS = { control: 'Control', ecografia: 'Ecografía', examen: 'Examen', otro: 'Otro' };
export const MOODS = { feliz: 'Feliz', tranquila: 'Tranquila', cansada: 'Cansada', ansiosa: 'Ansiosa', sensible: 'Sensible', con_nauseas: 'Con náuseas' };
export const MOOD_TONE = { feliz: 'butter', tranquila: 'mint', cansada: 'mist', ansiosa: 'peach', sensible: 'pink', con_nauseas: 'lilac' };
export const SYMPTOMS = ['Náuseas', 'Cansancio', 'Dolor de espalda', 'Acidez', 'Antojos', 'Hinchazón', 'Insomnio', 'Dolor de cabeza', 'Calambres', 'Contracciones de práctica'];

export const BAG = {
  mama: { label: 'Para mamá', items: ['Camisa de dormir o bata abierta adelante', 'Pantuflas y calcetines', 'Ropa interior cómoda', 'Toallas sanitarias post parto', 'Sostenes y protectores de lactancia', 'Artículos de aseo personal', 'Ropa cómoda para volver a casa', 'Cargador de celular largo', 'Snacks y botella de agua'] },
  bebe: { label: 'Para el bebé', items: ['Body y ropa para salir (2 o 3 mudas)', 'Gorro, mitones y calcetines', 'Pañales recién nacido', 'Toallitas húmedas', 'Manta o envoltorio', 'Silla de auto instalada'] },
  documentos: { label: 'Documentos', items: ['Cédula de identidad', 'Carnet o ficha de control prenatal', 'Exámenes y ecografías', 'Plan de parto (si tienes)', 'Datos del seguro de salud o previsión'] },
};
