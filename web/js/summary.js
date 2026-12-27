// Chiffres clés d'une période, et période d'avant à laquelle la comparer. Mêmes définitions que l'appli Android.
import { extremes, mean, sum } from './stats.js';
import { READING_HOURS } from './measures.js';
import { contains, getPeriod, select, shiftDate } from './periods.js';

export const HOT = 26, VERY_HOT = 28;

export function summarize({ indoor, weather }){
  const heated = indoor.filter(r => r.heatHours !== null);
  const heatHours = sum(heated.map(r => r.heatHours));
  const hoursAbove = limit => indoor.filter(r => r.t_int > limit).length * READING_HOURS;
  return {
    heatHours,
    // Rapportées aux jours réellement mesurés, pour comparer un mois entier et un mois en cours.
    heatHoursPerDay: heatHours === null ? null : heatHours / (heated.length * READING_HOURS / 24),
    heatingOn: indoor.some(r => r.setpoint !== null) || heatHours > 0,
    indoorMean: mean(indoor.map(r => r.t_int)),
    outdoorMean: mean(weather.map(r => r.t_ext)),
    gapMean: mean(indoor.map(r => r.gap)),
    indoorRange: extremes(indoor, 't_int'),
    outdoorRange: extremes(weather, 't_ext'),
    rain: sum(weather.map(r => r.rr1)),
    hotHours: hoursAbove(HOT),
    veryHotHours: hoursAbove(VERY_HOT)
  };
}

export function measuredSpan({ indoor, weather }){
  const dates = [indoor[0], weather[0], indoor.at(-1), weather.at(-1)].filter(Boolean).map(r => r.date);
  return dates.length ? { first: new Date(Math.min(...dates)), last: new Date(Math.max(...dates)) } : null;
}

// Période d'avant, arrêtée au même stade si celle affichée est en cours.
// null si elle n'a pas été mesurée depuis son début : la comparaison serait trompeuse.
export function previousPeriod(measures, period){
  const before = getPeriod(period.type, shiftDate(period.type, period.start, -1));
  const span = measuredSpan(measures);
  if (!span || span.first > before.start) return null;
  const running = contains(period, span.last);
  const sameStage = running ? Math.min(before.end, before.start.getTime() + (span.last - period.start) + 1000) : before.end;
  return { period: before, running, selection: select(measures, before.start, new Date(sameStage)) };
}