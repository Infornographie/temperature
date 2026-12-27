// Une anomalie est un épisode d'au moins une heure où l'écart int - ext sort de l'ordinaire, sans que le
// chauffage ou la consigne l'explique. L'ordinaire est l'écart moyen dans les mêmes conditions : même
// température extérieure (à 2 °C près), même moment de la journée, chauffage en service ou non.
import { deviation, mean } from './stats.js';

const BIN_WIDTH = 2;              // °C
const DAY_PART = 6;               // heures
const MIN_BIN_SIZE = 20;
const MIN_Z = 2;
const MIN_DELTA = 2;              // °C
const HEAT_MEMORY = 4;            // relevés pendant lesquels une chauffe se fait encore sentir
const SETPOINT_MARGIN = 1;        // °C sous la consigne avant de parler de froid
const MIN_READINGS = 2;
const MAX_PAUSE = 2 * 3600;       // secondes entre deux relevés d'un même épisode

const conditions = r =>
  [r.setpoint !== null, Math.round(r.t_ext / BIN_WIDTH), Math.floor(r.date.getHours() / DAY_PART)].join('/');

function isExplained(indoor, i, kind){
  const { t_int, setpoint } = indoor[i];
  if (kind === 'chaude') return indoor.slice(Math.max(0, i - HEAT_MEMORY), i + 1).some(r => r.heatHours > 0);
  return setpoint !== null && t_int >= setpoint - SETPOINT_MARGIN;
}

// Épisodes { kind, start, end, readings, peak, delta } : peak est le relevé le plus marqué, delta son écart à l'ordinaire.
export function findEpisodes(indoor){
  const usual = new Map();
  for (const [key, rows] of Map.groupBy(indoor.filter(r => r.gap !== null), conditions)){
    const gaps = rows.map(r => r.gap);
    if (gaps.length >= MIN_BIN_SIZE) usual.set(key, { average: mean(gaps), deviation: deviation(gaps) });
  }

  const episodes = [];
  indoor.forEach((row, i) => {
    const reference = row.gap === null ? null : usual.get(conditions(row));
    if (!reference) return;
    const delta = row.gap - reference.average;
    if (Math.abs(delta) < Math.max(MIN_DELTA, MIN_Z * reference.deviation)) return;
    const kind = delta > 0 ? 'chaude' : 'froide';
    if (isExplained(indoor, i, kind)) return;

    const current = episodes.at(-1);
    if (current?.kind !== kind || row.ts - current.end.ts > MAX_PAUSE){
      episodes.push({ kind, start: row, end: row, readings: 1, peak: row, delta });
      return;
    }
    current.end = row;
    current.readings++;
    if (Math.abs(delta) > Math.abs(current.delta)) Object.assign(current, { peak: row, delta });
  });
  return episodes.filter(e => e.readings >= MIN_READINGS);
}