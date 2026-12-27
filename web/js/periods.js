// Périodes affichées (jour, semaine, mois, année) et découpage de chacune en tranches :
// fine pour les courbes, coarse pour les barres, qui s'additionnent. L'appli Android utilise le même découpage.
import { clock, longDay, monthInitials, monthName, fullDay, shortDay, weekdayName, moment } from './formats.js';

const weekday = date => (date.getDay() + 6) % 7;   // lundi = 0
const dayNumber = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
const daysBetween = (start, date) => dayNumber(date) - dayNumber(start);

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

// Les tranches suivent l'horloge : un jour en compte toujours autant, même au changement d'heure.
const HALF_HOUR = {
  index: (start, d) => daysBetween(start, d) * 48 + d.getHours() * 2 + (d.getMinutes() >= 30 ? 1 : 0),
  date: (start, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate(), 0, i * 30)
};
const HOUR = {
  index: (start, d) => daysBetween(start, d) * 24 + d.getHours(),
  date: (start, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate(), i)
};
const DAY = {
  index: daysBetween,
  date: (start, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
};
const MONTH = {
  index: (start, d) => d.getMonth() - start.getMonth(),
  date: (start, i) => new Date(start.getFullYear(), start.getMonth() + i, 1)
};

// mark : repère sous l'axe, vide pour une tranche qui n'en porte pas. name : titre de l'infobulle.
const everyFiveDays = d => d.getDate() === 1 || d.getDate() % 5 === 0 ? String(d.getDate()) : '';
const everyTwoHours = d => d.getMinutes() === 0 && d.getHours() % 2 === 0 ? `${d.getHours()} h` : '';
const monthStart = d => d.getDate() === 1 ? monthInitials(d) : '';
const hourSpan = d => `${d.getHours()} h à ${d.getHours() + 1} h`;

const PERIODS = {
  day: {
    start: d => new Date(d.getFullYear(), d.getMonth(), d.getDate()),
    shift: addDays,
    fine: { slot: HALF_HOUR, mark: everyTwoHours, name: clock },
    coarse: { slot: HOUR, mark: everyTwoHours, name: hourSpan }
  },
  week: {
    start: d => new Date(d.getFullYear(), d.getMonth(), d.getDate() - weekday(d)),
    shift: (d, n) => addDays(d, 7 * n),
    fine: { slot: HOUR, mark: d => d.getHours() === 0 ? weekdayName(d) : '', name: moment },
    coarse: { slot: DAY, mark: weekdayName, name: longDay }
  },
  month: {
    start: d => new Date(d.getFullYear(), d.getMonth(), 1),
    shift: addMonths,
    fine: { slot: DAY, mark: everyFiveDays, name: longDay },
    coarse: { slot: DAY, mark: everyFiveDays, name: longDay }
  },
  year: {
    start: d => new Date(d.getFullYear(), 0, 1),
    shift: (d, n) => addMonths(d, 12 * n),
    fine: { slot: DAY, mark: monthStart, name: longDay },
    coarse: { slot: MONTH, mark: monthStart, name: monthName }
  }
};

export const shiftDate = (type, date, n) => PERIODS[type].shift(date, n);

function cut({ slot, mark, name }, start, end){
  const count = slot.index(start, new Date(end - 1)) + 1;
  const dates = Array.from({ length: count }, (_, i) => slot.date(start, i));
  return { count, dates, index: date => slot.index(start, date), marks: dates.map(mark), names: dates.map(name) };
}

export function getPeriod(type, anchor){
  const spec = PERIODS[type];
  const start = spec.start(anchor);
  const end = spec.shift(start, 1);
  return { type, start, end, fine: cut(spec.fine, start, end), coarse: cut(spec.coarse, start, end) };
}

export const contains = ({ start, end }, date) => date >= start && date < end;

export function select({ indoor, weather }, start, end){
  const inside = r => contains({ start, end }, r.date);
  return { indoor: indoor.filter(inside), weather: weather.filter(inside) };
}

// Regroupe les valeurs d'un champ par tranche. Une tranche sans mesure vaut null.
export function slice(rows, slots, field, merge, dateOf = row => row.date){
  const values = Array.from({ length: slots.count }, () => []);
  for (const row of rows){
    if (row[field] === null) continue;
    values[Math.min(slots.count - 1, Math.max(0, slots.index(dateOf(row))))].push(row[field]);
  }
  return values.map(v => v.length ? merge(v) : null);
}

export function periodLabel({ type, start, end }){
  if (type === 'day') return `${weekdayName(start)} ${fullDay(start)}`;
  if (type === 'week') return `Semaine du ${shortDay(start)} au ${shortDay(addDays(end, -1))}`;
  return type === 'month' ? monthName(start) : String(start.getFullYear());
}