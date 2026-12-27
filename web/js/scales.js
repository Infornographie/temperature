// Échelles verticales stables d'une période à l'autre, pour comparer deux graphiques d'un coup d'œil.
// Elles viennent des valeurs déjà observées pendant les saisons que la période affichée traverse.
import { present } from './stats.js';

const FALLBACK = { temp: { min: 0, max: 40 }, gap: { min: -5, max: 10 } };

const seasonOf = date => Math.floor((date.getMonth() + 1) % 12 / 3);   // 0 = hiver (déc. à fév.)

function range(values, fallback){
  const kept = present(values);
  if (!kept.length) return fallback;
  const min = kept.reduce((a, b) => Math.min(a, b)), max = kept.reduce((a, b) => Math.max(a, b));
  return { min: Math.floor(min) - 1, max: Math.ceil(max) + 1 };
}

export function periodScales({ indoor, weather }, period){
  const seasons = new Set(period.fine.dates.map(seasonOf));
  const inSeason = r => seasons.has(seasonOf(r.date));
  const inside = indoor.filter(inSeason), outside = weather.filter(inSeason);
  return {
    temp: range([...inside.flatMap(r => [r.t_int, r.setpoint]), ...outside.map(r => r.t_ext)], FALLBACK.temp),
    gap: range(inside.map(r => r.gap), FALLBACK.gap)
  };
}