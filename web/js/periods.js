// Périodes affichées (jour, semaine, mois, année) et découpage de chacune en tranches de graphique.
import { mean, sum } from './stats.js';

const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const MONTHS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];

const weekday = date => (date.getDay() + 6) % 7;   // lundi = 0

function addDays(date, n){
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

// Le 31 janvier + 1 mois donne le 28 (ou 29) février, pas le 3 mars.
function addMonths(date, n){
  const lastDay = new Date(date.getFullYear(), date.getMonth() + n + 1, 0).getDate();
  return new Date(date.getFullYear(), date.getMonth() + n, Math.min(date.getDate(), lastDay));
}

const PERIODS = {
  day: {
    start: d => new Date(d.getFullYear(), d.getMonth(), d.getDate()),
    shift: addDays,
    count: () => 48,
    bucket: d => d.getHours() * 2 + (d.getMinutes() >= 30 ? 1 : 0),
    bucketDate: (start, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate(), 0, i * 30),
    label: i => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
    trendWindow: 4, rateWindow: 3
  },
  week: {
    start: d => new Date(d.getFullYear(), d.getMonth(), d.getDate() - weekday(d)),
    shift: (d, n) => addDays(d, 7 * n),
    count: () => 168,
    bucket: d => weekday(d) * 24 + d.getHours(),
    bucketDate: (start, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate(), i),
    label: i => i % 24 === 0 ? DAYS[i / 24] : '',
    trendWindow: 48, rateWindow: 5
  },
  month: {
    start: d => new Date(d.getFullYear(), d.getMonth(), 1),
    shift: addMonths,
    count: start => new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate(),
    bucket: d => d.getDate() - 1,
    bucketDate: (start, i) => new Date(start.getFullYear(), start.getMonth(), i + 1),
    label: i => String(i + 1),
    trendWindow: 7, rateWindow: 3
  },
  year: {
    start: d => new Date(d.getFullYear(), 0, 1),
    shift: (d, n) => addMonths(d, 12 * n),
    count: () => 12,
    bucket: d => d.getMonth(),
    bucketDate: (start, i) => new Date(start.getFullYear(), i, 1),
    label: i => MONTHS[i],
    trendWindow: 3, rateWindow: 2
  }
};

export const PERIOD_TYPES = Object.keys(PERIODS);
export const shiftDate = (type, date, n) => PERIODS[type].shift(date, n);

export function getPeriod(type, anchor){
  const spec = PERIODS[type];
  const start = spec.start(anchor);
  const count = spec.count(start);
  const indexes = Array.from({ length: count }, (_, i) => i);
  return {
    type, start, count,
    end: spec.shift(start, 1),
    bucket: spec.bucket,
    labels: indexes.map(spec.label),
    dates: indexes.map(i => spec.bucketDate(start, i)),
    trendWindow: spec.trendWindow,
    rateWindow: spec.rateWindow
  };
}

export function selectPeriod(measures, period){
  const inside = r => r.date >= period.start && r.date < period.end;
  return { indoor: measures.indoor.filter(inside), weather: measures.weather.filter(inside) };
}

// Une valeur par tranche de graphique, null quand la tranche est vide.
export function aggregate({ indoor, weather }, period){
  const inside = Array.from({ length: period.count }, () => []);
  const outside = Array.from({ length: period.count }, () => []);
  for (const row of indoor) inside[period.bucket(row.date)].push(row);
  for (const row of weather) outside[period.bucket(row.date)].push(row);
  return period.dates.map((_, i) => {
    const heat = mean(inside[i].map(r => r.heatShare));
    return {
      t_int: mean(inside[i].map(r => r.t_int)),
      t_ext: mean(outside[i].map(r => r.t_ext)),
      gap: mean(inside[i].map(r => r.gap)),
      rr1: sum(outside[i].map(r => r.rr1)),
      heatPct: heat === null ? null : heat * 100,
      rateInt: mean(inside[i].map(r => r.rateInt)),
      rateExt: mean(outside[i].map(r => r.rateExt))
    };
  });
}

export function hourlyProfile({ indoor, weather }){
  const at = (rows, hour, field) => mean(rows.filter(r => r.date.getHours() === hour).map(r => r[field]));
  return Array.from({ length: 24 }, (_, h) => ({ t_int: at(indoor, h, 't_int'), t_ext: at(weather, h, 't_ext') }));
}

const LABEL_FORMATS = {
  day: { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' },
  month: { month: 'long', year: 'numeric' },
  year: { year: 'numeric' }
};

export function periodLabel({ type, start, end }){
  if (type !== 'week') return start.toLocaleDateString('fr-FR', LABEL_FORMATS[type]);
  const from = start.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
  const to = addDays(end, -1).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
  return `Semaine du ${from} au ${to}`;
}

const BUCKET_FORMATS = {
  day: { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' },
  week: { weekday: 'long', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' },
  month: { weekday: 'long', day: '2-digit', month: 'long' },
  year: { month: 'long', year: 'numeric' }
};

export const bucketLabel = (period, i) => period.dates[i].toLocaleString('fr-FR', BUCKET_FORMATS[period.type]);
