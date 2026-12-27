// Transforme les points bruts en deux séries indépendantes :
//   weather : une ligne par heure Météo-France { ts, date, t_ext, rr1, rateExt, isDay }
//   indoor  : une ligne par demi-heure Netatmo { ts, date, t_int, t_ext, gap, setpoint, heatHours, rateInt, isDay }
// La pluie et la température extérieure se lisent dans weather. Le t_ext de indoor est interpolé,
// uniquement pour calculer l'écart int - ext au même instant.

export const READING_HOURS = 0.5;     // durée couverte par un relevé Netatmo
const MAX_INTERPOLATION = 3 * 3600;   // au-delà, le trou météo est trop long pour deviner
const MAX_EDGE = 3600;                // au bord des données, on accepte le relevé le plus proche
const MIN_RATE_STEP = 1200;           // en dessous, le bruit du capteur devient une vitesse absurde
const MAX_RATE_STEP = 5400;
const FROST_GUARD = 7;                // consigne hors gel : le chauffage est éteint, elle ne demande rien

function toNumber(value){
  const n = parseFloat(value);
  return Number.isNaN(n) ? null : n;
}

function sortedRows(points, build){
  return Object.keys(points).map(Number).sort((a, b) => a - b)
    .map(ts => ({ ts, date: new Date(ts * 1000), ...build(points[ts]) }));
}

// Vitesse en °C/h entre deux relevés consécutifs
function addRates(rows, valueField, rateField){
  rows.forEach((row, i) => {
    const previous = rows[i - 1];
    const step = previous ? row.ts - previous.ts : 0;
    const usable = step >= MIN_RATE_STEP && step <= MAX_RATE_STEP
      && row[valueField] !== null && previous[valueField] !== null;
    row[rateField] = usable ? (row[valueField] - previous[valueField]) / (step / 3600) : null;
  });
}

// Renvoie une fonction ts -> température extérieure. Les appels doivent se faire à ts croissant.
function outdoorReader(weather){
  const known = weather.filter(r => r.t_ext !== null);
  let next = 0;
  return ts => {
    while (next < known.length && known[next].ts < ts) next++;
    const after = known[next], before = known[next - 1];
    if (after && after.ts === ts) return after.t_ext;
    if (before && after){
      const span = after.ts - before.ts;
      if (span <= MAX_INTERPOLATION) return before.t_ext + (after.t_ext - before.t_ext) * (ts - before.ts) / span;
    }
    const nearest = [before, after].filter(Boolean).sort((a, b) => Math.abs(a.ts - ts) - Math.abs(b.ts - ts))[0];
    return nearest && Math.abs(nearest.ts - ts) <= MAX_EDGE ? nearest.t_ext : null;
  };
}

function heatHours(point){
  const on = toNumber(point.boiler_on) ?? 0, off = toNumber(point.boiler_off) ?? 0;
  return on + off > 0 ? on / (on + off) * READING_HOURS : null;
}

function setpoint(point){
  const value = toNumber(point.sp_temp);
  return value > FROST_GUARD ? value : null;
}

export function buildMeasures(netatmoPoints, meteoPoints, isDaytime){
  const weather = sortedRows(meteoPoints, p => ({ t_ext: toNumber(p.t_ext), rr1: toNumber(p.rr1) }));
  addRates(weather, 't_ext', 'rateExt');

  const indoor = sortedRows(netatmoPoints, p => ({ t_int: toNumber(p.t_int), setpoint: setpoint(p), heatHours: heatHours(p) }))
    .filter(r => r.t_int !== null);
  addRates(indoor, 't_int', 'rateInt');
  // Une demi-heure chauffée ne dit rien de l'isolation ni des protections : sa vitesse est écartée.
  indoor.forEach((row, i) => { if (indoor[i - 1]?.heatHours > 0) row.rateInt = null; });

  const outdoorAt = outdoorReader(weather);
  for (const row of indoor){
    row.t_ext = outdoorAt(row.ts);
    row.gap = row.t_ext === null ? null : row.t_int - row.t_ext;
  }
  for (const row of [...weather, ...indoor]) row.isDay = isDaytime(row.date);
  return { indoor, weather };
}
