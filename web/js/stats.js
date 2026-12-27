// Petits calculs partagés. Les valeurs absentes valent null et sont ignorées.

export const present = values => values.filter(v => v !== null && v !== undefined);

export function mean(values){
  const kept = present(values);
  return kept.length ? kept.reduce((a, b) => a + b, 0) / kept.length : null;
}

export const sum = values => present(values).reduce((a, b) => a + b, 0);

export function movingAverage(values, window){
  return values.map((_, i) => mean(values.slice(Math.max(0, i - window + 1), i + 1)));
}

export function extremes(rows, field){
  let min = null, max = null;
  for (const row of rows){
    if (row[field] === null) continue;
    if (!min || row[field] < min[field]) min = row;
    if (!max || row[field] > max[field]) max = row;
  }
  return { min, max };
}
