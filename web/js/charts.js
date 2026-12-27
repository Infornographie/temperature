// Les graphiques d'une période, un par question.
import { fillSingleGaps, mean, smooth, sum } from './stats.js';
import { slice } from './periods.js';
import { degrees, duration, fullDay, millimetres, number, signedDegrees, signedSpeed } from './formats.js';
import { COLOR, bars, draw, drawSlots, line, previousBars, previousLine, valueAxis } from './chart.js';

const curve = (rows, slots, field) => fillSingleGaps(slice(rows, slots, field, mean));

export function drawTemperatures({ period, selection, previous, scales }){
  const { fine } = period;
  // La consigne garde sa valeur jusqu'à la suivante : des paliers, sauf quand une tranche est une moyenne du jour.
  const stepped = period.type === 'day' || period.type === 'week';
  const datasets = [
    line('Intérieur', curve(selection.indoor, fine, 't_int'), COLOR.indoor),
    line('Extérieur', curve(selection.weather, fine, 't_ext'), COLOR.outdoor)
  ];
  const setpoint = curve(selection.indoor, fine, 'setpoint');
  if (setpoint.some(v => v !== null)) datasets.push(line('Consigne', setpoint, COLOR.text, { borderDash: [5, 4], borderWidth: 1.5, stepped }));
  if (previous) datasets.push(
    previousLine('Intérieur', curve(previous.selection.indoor, previous.period.fine, 't_int'), COLOR.indoor),
    previousLine('Extérieur', curve(previous.selection.weather, previous.period.fine, 't_ext'), COLOR.outdoor)
  );
  drawSlots('chart-temp', fine, { datasets, y: valueAxis('°C', scales.temp) });
}

export function drawHeating({ period, selection, previous }){
  // À l'échelle d'une heure, les minutes parlent mieux que des fractions d'heure.
  const inMinutes = period.type === 'day';
  const factor = inMinutes ? 60 : 1;
  const heat = (rows, slots) => slice(rows, slots, 'heatHours', values => sum(values) * factor);
  const format = value => duration(value / factor);
  const datasets = [bars('Chauffage', heat(selection.indoor, period.coarse), COLOR.heat, format)];
  if (previous) datasets.unshift(previousBars('Chauffage', heat(previous.selection.indoor, previous.period.coarse), COLOR.heat, format));
  drawSlots('chart-heat', period.coarse, {
    datasets, y: valueAxis(inMinutes ? 'minutes' : 'heures', { beginAtZero: true, ...(inMinutes ? { max: 60 } : { suggestedMax: 1 }) })
  });
}

export function drawRain({ period, selection, previous }){
  // La pluie datée de 15 h est tombée entre 14 h et 15 h.
  const rain = (rows, slots) => slice(rows, slots, 'rr1', sum, row => new Date(row.date - 1000));
  const datasets = [bars('Pluie', rain(selection.weather, period.coarse), COLOR.rain, millimetres)];
  if (previous) datasets.unshift(previousBars('Pluie', rain(previous.selection.weather, previous.period.coarse), COLOR.rain, millimetres));
  drawSlots('chart-rain', period.coarse, { datasets, y: valueAxis('mm', { beginAtZero: true, suggestedMax: 1 }) });
}

// Un point par journée complète : la période affichée en couleur, toutes les autres en gris.
export function drawSimilarDays(id, { days, isShown, x, y, color, xTitle, yTitle, format }){
  const known = days.filter(d => d[x] !== null && d[y] !== null);
  const dots = (label, rows, options) => ({
    label, data: rows.map(d => ({ x: d[x], y: d[y] })), pointRadius: 5, pointHoverRadius: 7, pointBorderColor: COLOR.surface, ...options,
    notes: rows.map(d => `${fullDay(d.date)} : ${format(d[y])} pour ${degrees(d[x])} dehors`)
  });
  draw(id, {
    type: 'scatter',
    datasets: [
      dots('Période affichée', known.filter(d => isShown(d.date)), { backgroundColor: color }),
      dots('Autres jours', known.filter(d => !isShown(d.date)), { backgroundColor: COLOR.other })
    ],
    interaction: { mode: 'nearest', intersect: true },
    title: () => '',
    scales: { x: valueAxis(xTitle), y: valueAxis(yTitle) }
  });
}

export function drawHourlyProfile({ selection, scales }){
  const hours = Array.from({ length: 24 }, (_, h) => `${h} h`);
  const slots = { count: 24, index: date => date.getHours(), names: hours, marks: hours.map((name, h) => h % 2 ? '' : name) };
  const datasets = [
    line('Intérieur', slice(selection.indoor, slots, 't_int', mean), COLOR.indoor),
    line('Extérieur', slice(selection.weather, slots, 't_ext', mean), COLOR.outdoor)
  ];
  const setpoint = slice(selection.indoor, slots, 'setpoint', mean);
  if (setpoint.some(v => v !== null)) datasets.push(line('Consigne', setpoint, COLOR.text, { borderDash: [5, 4], borderWidth: 1.5 }));
  drawSlots('chart-hourly', slots, { datasets, y: valueAxis('°C', scales.temp) });
}

// Sur un jour, la vitesse au fil des heures. Au-delà, sa moyenne le jour et la nuit : sur 24 h elle est presque nulle.
export function drawRates({ period, selection, previous }){
  const { indoor, weather } = selection;
  const y = valueAxis('°C/h', { grid: { color: ({ tick }) => tick?.value === 0 ? COLOR.muted : COLOR.grid } });
  if (period.type === 'day'){
    const rate = (label, rows, slots, field, color) => line(label, smooth(curve(rows, slots, field)), color, { format: signedSpeed });
    const datasets = [
      rate('Intérieur', indoor, period.fine, 'rateInt', COLOR.indoor),
      rate('Extérieur', weather, period.fine, 'rateExt', COLOR.outdoor)
    ];
    return drawSlots('chart-rate', period.fine, { datasets, y });
  }
  const speed = (isDay, { selection: chosen, period: { coarse } }) => slice(chosen.indoor.filter(r => r.isDay === isDay), coarse, 'rateInt', mean);
  const shown = { selection, period };
  const datasets = [
    bars('Le jour', speed(true, shown), COLOR.indoor, signedSpeed),
    bars('La nuit', speed(false, shown), COLOR.muted, signedSpeed)
  ];
  // En vue mois, quatre barres par jour seraient illisibles.
  if (previous && period.type !== 'month') datasets.push(
    previousBars('Le jour', speed(true, previous), COLOR.indoor, signedSpeed),
    previousBars('La nuit', speed(false, previous), COLOR.muted, signedSpeed)
  );
  drawSlots('chart-rate', period.coarse, { datasets, y });
}

// Un point par épisode, posé sur la courbe ; plusieurs dans la même tranche partagent leur point.
function episodeDots(label, episodes, gaps, slots, color){
  const notes = Array(slots.count).fill(null);
  for (const { peak, delta } of episodes){
    const i = slots.index(peak.date);
    const note = `${label} : ${degrees(peak.t_int)} dedans, ${number(Math.abs(delta))}° de ${delta > 0 ? 'plus' : 'moins'} que d'habitude`;
    notes[i] = notes[i] ? [notes[i], note].flat() : note;
  }
  return {
    label, notes, data: gaps.map((gap, i) => notes[i] ? gap : null), showLine: false, order: -1, pointStyle: 'circle',
    borderColor: COLOR.surface, backgroundColor: color, pointRadius: 6, pointHoverRadius: 7
  };
}

export function drawGap({ period, selection, previous, scales, episodes }){
  const { fine } = period;
  const gaps = curve(selection.indoor, fine, 'gap');
  const ofKind = kind => episodes.filter(e => e.kind === kind);
  const datasets = [line('Écart', gaps, COLOR.muted, { format: signedDegrees })];
  if (previous) datasets.push(
    { ...previousLine('Écart', curve(previous.selection.indoor, previous.period.fine, 'gap'), COLOR.muted), format: signedDegrees }
  );
  if (ofKind('chaude').length) datasets.push(episodeDots('Anomalie chaude', ofKind('chaude'), gaps, fine, COLOR.hot));
  if (ofKind('froide').length) datasets.push(episodeDots('Anomalie froide', ofKind('froide'), gaps, fine, COLOR.cold));
  drawSlots('chart-gap', fine, { datasets, y: valueAxis('°C', scales.gap) });
}