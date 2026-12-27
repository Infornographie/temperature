// Une anomalie est un écart int - ext inhabituel pour la température extérieure du moment :
// au moins 2 écarts-types et 2 °C de différence avec l'écart moyen de la même tranche de 2 °C.
import { mean } from './stats.js';

const BIN_WIDTH = 2;
const MIN_BIN_SIZE = 5;
const MIN_Z = 2;
const MIN_DELTA = 2;

const binOf = row => Math.round(row.t_ext / BIN_WIDTH) * BIN_WIDTH;

function describe(gaps){
  const average = mean(gaps);
  const variance = gaps.length > 1 ? gaps.reduce((a, g) => a + (g - average) ** 2, 0) / (gaps.length - 1) : 0;
  return { average, deviation: Math.sqrt(variance), size: gaps.length };
}

// Ajoute à chaque ligne anomalyKind ('chaude', 'froide' ou null) et expectedGap.
export function markAnomalies(indoor){
  const rows = indoor.filter(r => r.gap !== null);
  const bins = Object.groupBy(rows, binOf);
  const stats = Object.fromEntries(Object.entries(bins).map(([bin, members]) => [bin, describe(members.map(r => r.gap))]));

  for (const row of indoor){
    row.anomalyKind = null;
    if (row.gap === null) continue;
    const { average, deviation, size } = stats[binOf(row)];
    const delta = row.gap - average;
    row.expectedGap = average;
    if (size < MIN_BIN_SIZE || deviation === 0) continue;
    if (Math.abs(delta) >= MIN_DELTA && Math.abs(delta) / deviation >= MIN_Z) row.anomalyKind = delta > 0 ? 'chaude' : 'froide';
  }
}
