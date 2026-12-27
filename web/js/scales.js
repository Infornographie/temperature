// Échelles verticales stables d'une période à l'autre, pour comparer deux graphiques d'un coup d'œil.
// Elles viennent des valeurs déjà observées pendant les saisons que la période affichée traverse.
import { present } from './stats.js';
import { PERIOD_TYPES, getPeriod } from './periods.js';

const FALLBACK = { temp: { min: 0, max: 40 }, gap: { min: -5, max: 10 } };
const MIN_RAIN_SCALE = 2;

const seasonOf = date => Math.floor((date.getMonth() + 1) % 12 / 3);   // 0 = hiver (déc. à fév.)

function range(values, fallback){
  const kept = present(values);
  if (!kept.length) return fallback;
  const min = kept.reduce((a, b) => Math.min(a, b)), max = kept.reduce((a, b) => Math.max(a, b));
  return { min: Math.floor(min) - 1, max: Math.ceil(max) + 1 };
}

export function periodScales({ indoor, weather }, period){
  const seasons = new Set(period.dates.map(seasonOf));
  const inSeason = r => seasons.has(seasonOf(r.date));
  const inside = indoor.filter(inSeason), outside = weather.filter(inSeason);
  return {
    temp: range([...inside.map(r => r.t_int), ...outside.map(r => r.t_ext)], FALLBACK.temp),
    gap: range(inside.map(r => r.gap), FALLBACK.gap)
  };
}

// Pour chaque type de période, la plus forte pluie déjà tombée dans une seule tranche de graphique.
export function rainScales(weather){
  return Object.fromEntries(PERIOD_TYPES.map(type => {
    const totals = new Map();
    let period = null;
    for (const row of weather){
      if (!period || row.date >= period.end) period = getPeriod(type, row.date);
      const key = `${period.start.getTime()}/${period.bucket(row.date)}`;
      totals.set(key, (totals.get(key) ?? 0) + (row.rr1 ?? 0));
    }
    const highest = Math.max(0, ...totals.values());
    return [type, Math.max(MIN_RAIN_SCALE, Math.ceil(highest * 1.15))];
  }));
}
