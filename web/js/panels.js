// Panneaux de texte : chiffres clés, comparaison à météo semblable, tableau jour / nuit, liste d'anomalies.
import { READING_HOURS } from './measures.js';
import { mean } from './stats.js';
import { HOT, VERY_HOT } from './summary.js';
import { clock, degrees, duration, fullDay, millimetres, moment, number, shortDay, signedDegrees, signedSpeed } from './formats.js';

const fill = (id, html) => { document.getElementById(id).innerHTML = html; };
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

const card = ({ label, value, color, notes }) =>
  `<div class="stat-card ${color ?? ''}"><div class="lbl">${label}</div><div class="val">${value}</div>${
    notes.filter(Boolean).map(note => `<div class="note">${note}</div>`).join('')}</div>`;

export function showStats({ now, before, period, episodes }){
  const isDay = period.type === 'day';
  const compared = value => before && `avant : ${value(before)}`;
  const when = date => isDay ? `à ${clock(date)}` : moment(date);
  const range = ({ min, max }, field) => min
    ? [`min ${degrees(min[field])}, ${when(min.date)}`, `max ${degrees(max[field])}, ${when(max.date)}`] : [];
  const heating = s => isDay ? duration(s.heatHours) : `${duration(s.heatHoursPerDay)} par jour`;
  const count = kind => episodes.filter(e => e.kind === kind).length;

  const cards = [];
  if (now.heatingOn) cards.push({
    label: 'Chauffage', color: 'heat', value: duration(now.heatHours), notes: [!isDay && heating(now), compared(heating)]
  });
  cards.push(
    { label: 'Intérieur moyen', color: 'indoor', value: degrees(now.indoorMean),
      notes: [...range(now.indoorRange, 't_int'), compared(s => degrees(s.indoorMean))] },
    { label: 'Extérieur moyen', color: 'outdoor', value: degrees(now.outdoorMean),
      notes: [...range(now.outdoorRange, 't_ext'), compared(s => degrees(s.outdoorMean))] });
  if (now.hotHours) cards.push({
    label: `Au-dessus de ${HOT} °C`, color: 'hot', value: duration(now.hotHours),
    notes: [`dont ${duration(now.veryHotHours)} au-dessus de ${VERY_HOT} °C`, compared(s => duration(s.hotHours))]
  });
  cards.push(
    { label: 'Pluie', color: 'rain', value: millimetres(now.rain), notes: [compared(s => millimetres(s.rain))] },
    { label: 'Anomalies', value: episodes.length,
      notes: episodes.length ? [[['chaude', count('chaude')], ['froide', count('froide')]].filter(([, n]) => n).map(([kind, n]) => plural(n, kind)).join(', ')] : [] });
  fill('stat-grid', cards.map(card).join(''));
}

const PREVIOUS_NAMES = { day: 'la veille', week: 'la semaine précédente', month: 'le mois précédent', year: "l'année précédente" };

// Dit ce que couvrent les chiffres : période entamée avant les premières mesures, encore en cours, ou comparée.
export function showCoverage({ period, span, wantsComparison, previous }){
  const notes = [];
  if (span && span.first > period.start && span.first < period.end) notes.push(`Mesures à partir du ${fullDay(span.first)}.`);
  if (span && span.last >= period.start && span.last < period.end) notes.push(`Dernière mesure ${moment(span.last)}.`);
  if (previous) notes.push(`Avant : ${PREVIOUS_NAMES[period.type]}${previous.running ? ', au même stade' : ''}.`);
  else if (wantsComparison) notes.push('Pas de comparaison : la période précédente n\'a pas été mesurée en entier.');
  fill('coverage', notes.join(' '));
}

function similarSentence(comparison, format, measure, likeness){
  if (!comparison) return 'Pas assez d\'autres jours comparables pour situer cette période.';
  const { actual, usual, days } = comparison;
  const gap = format(actual) === format(usual) ? 'autant' : `${format(Math.abs(actual - usual))} de ${actual > usual ? 'plus' : 'moins'}`;
  return `<b>${format(actual)}</b> ${measure}, contre <b>${format(usual)}</b> les autres jours ${likeness} : `
    + `${gap}. ${days > 1 ? `${days} jours comparés.` : '1 jour comparé.'}`;
}
export const showSimilarWinter = comparison =>
  fill('similar-winter-text', similarSentence(comparison, duration, 'de chauffe par jour', 'aussi froids'));
export const showSimilarSummer = comparison =>
  fill('similar-summer-text', similarSentence(comparison, degrees, 'au plus chaud de la journée', 'aussi chauds'));

export function showDayNight({ indoor, weather }){
  const average = (rows, name, isDay) => mean(rows.filter(r => r.isDay === isDay).map(r => r[name]));
  const row = (label, rows, name, isRate) => {
    const day = average(rows, name, true), night = average(rows, name, false);
    const format = isRate ? signedSpeed : degrees;
    const difference = isRate ? '' : signedDegrees(day === null || night === null ? null : day - night);
    return `<tr class="${isRate ? 'secondary' : ''}"><td>${label}</td><td>${format(day)}</td><td>${format(night)}</td><td>${difference}</td></tr>`;
  };
  fill('daynight-body', [
    row('Intérieur', indoor, 't_int', false),
    row('Extérieur', weather, 't_ext', false),
    row('Vitesse intérieure, hors chauffe', indoor, 'rateInt', true),
    row('Vitesse extérieure', weather, 'rateExt', true)
  ].join(''));
}

export function showEpisodes(episodes){
  fill('anomaly-list', episodes.toReversed().map(({ kind, start, end, peak, delta }) => {
    const until = new Date(end.date.getTime() + READING_HOURS * 3600 * 1000);
    const sameDay = start.date.toDateString() === until.toDateString();
    return `<div><span class="${kind}">■ ${kind}</span> ${shortDay(start.date)}, de ${clock(start.date)} à ${sameDay ? '' : `${shortDay(until)} `}${clock(until)} : `
      + `${degrees(peak.t_int)} dedans pour ${degrees(peak.t_ext)} dehors, ${number(Math.abs(delta))}° de ${delta > 0 ? 'plus' : 'moins'} que d'habitude</div>`;
  }).join('') || 'Aucune sur cette période.');
}