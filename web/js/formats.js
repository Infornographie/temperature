// Écriture des valeurs, en français. Une valeur absente s'affiche par un tiret.
const NOTHING = '–';

const written = write => value => value === null || value === undefined ? NOTHING : write(value);
export const number = (value, digits = 1) =>
  value.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const signed = (value, digits = 1) => (value >= 0 ? '+' : '') + number(value, digits);

export const degrees = written(v => `${number(v)} °C`);
export const signedDegrees = written(v => `${signed(v)}°`);
export const signedSpeed = written(v => `${signed(v, 2)} °C/h`);
export const millimetres = written(v => `${number(v)} mm`);

export const duration = written(hours => {
  const minutes = Math.round(hours * 60);
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
  return `${Math.round(hours)} h`;
});

const dateFormat = options => {
  const format = new Intl.DateTimeFormat('fr-FR', options);
  return date => format.format(date).replace(/(^| )1 (?=\p{L})/u, '$11er ');
};
export const clock = dateFormat({ hour: '2-digit', minute: '2-digit' });
export const longDay = dateFormat({ weekday: 'long', day: 'numeric', month: 'long' });
export const shortDay = dateFormat({ weekday: 'short', day: '2-digit', month: '2-digit' });
export const fullDay = dateFormat({ day: 'numeric', month: 'long', year: 'numeric' });
export const monthName = dateFormat({ month: 'long', year: 'numeric' });
export const weekdayName = dateFormat({ weekday: 'short' });
export const monthInitials = dateFormat({ month: 'short' });
export const moment = date => `${shortDay(date)} à ${clock(date)}`;