// Petits calculs partagés. Les valeurs absentes valent null et sont ignorées.

export const present = values => values.filter(v => v !== null && v !== undefined);

export function sum(values){
  const kept = present(values);
  return kept.length ? kept.reduce((a, b) => a + b, 0) : null;
}

export function mean(values){
  const kept = present(values);
  return kept.length ? sum(kept) / kept.length : null;
}

export function deviation(values){
  const average = mean(values);
  return values.length > 1 ? Math.sqrt(sum(values.map(v => (v - average) ** 2)) / (values.length - 1)) : 0;
}

// Moyenne avec les voisins, sans inventer de valeur là où il n'y en a pas.
export const smooth = (values, reach = 1) =>
  values.map((value, i) => value === null ? null : mean(values.slice(Math.max(0, i - reach), i + reach + 1)));

// La météo est horaire et le jour découpé en demi-heures : un vide isolé est comblé, un vrai trou reste visible.
export const fillSingleGaps = values =>
  values.map((value, i) => value ?? (i > 0 && i < values.length - 1 && values[i - 1] !== null && values[i + 1] !== null
    ? (values[i - 1] + values[i + 1]) / 2 : null));

export function extremes(rows, field){
  let min = null, max = null;
  for (const row of rows){
    if (row[field] === null) continue;
    if (!min || row[field] < min[field]) min = row;
    if (!max || row[field] > max[field]) max = row;
  }
  return { min, max };
}