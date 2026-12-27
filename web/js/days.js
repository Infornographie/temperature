// Une ligne par journée complète, pour comparer des jours de météo semblable.
import { extremes, mean, sum } from './stats.js';

const MIN_INDOOR = 44, MIN_OUTDOOR = 20;   // relevés nécessaires pour qu'une journée compte
const SIMILAR = 1.5;                       // °C d'écart entre deux jours de météo semblable
const MIN_SIMILAR_DAYS = 3;

export function dailyRows({ indoor, weather }){
  const byDay = rows => Map.groupBy(rows, r => r.date.toDateString());
  const outside = byDay(weather);
  return [...byDay(indoor)].flatMap(([day, rows]) => {
    const sky = outside.get(day) ?? [];
    if (rows.length < MIN_INDOOR || sky.length < MIN_OUTDOOR) return [];
    return [{
      date: new Date(day),
      outdoorMean: mean(sky.map(r => r.t_ext)),
      outdoorMax: extremes(sky, 't_ext').max?.t_ext ?? null,
      indoorMax: extremes(rows, 't_int').max?.t_int ?? null,
      // Une journée où le chauffage a été éteint ne dit rien du besoin de chaleur.
      heatHours: rows.every(r => r.setpoint !== null) ? sum(rows.map(r => r.heatHours)) : null
    }];
  });
}

// Compare la mesure y des jours retenus à celle des autres jours dont la météo x est proche.
// null quand moins de la moitié des jours retenus ont des jours comparables.
export function compareSimilarDays(days, isShown, x, y){
  const known = days.filter(d => d[x] !== null && d[y] !== null);
  const shown = known.filter(d => isShown(d.date)), others = known.filter(d => !isShown(d.date));
  const pairs = shown.flatMap(day => {
    const similar = others.filter(o => Math.abs(o[x] - day[x]) <= SIMILAR);
    return similar.length >= MIN_SIMILAR_DAYS ? [{ actual: day[y], usual: mean(similar.map(o => o[y])) }] : [];
  });
  if (!pairs.length || pairs.length < shown.length / 2) return null;
  return { actual: mean(pairs.map(p => p.actual)), usual: mean(pairs.map(p => p.usual)), days: pairs.length };
}