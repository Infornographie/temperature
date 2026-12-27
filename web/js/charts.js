// Les quatre graphiques (Chart.js, chargé par index.html).
import { movingAverage } from './stats.js';
import { bucketLabel, hourlyProfile } from './periods.js';

const COLOR = {
  text: '#e9e6dd', muted: '#8b93a1', grid: '#2b323d',
  indoor: '#e0a34e', outdoor: '#4fa8b0', indoorTrend: '#f5c98a', outdoorTrend: '#9adfe4',
  rain: '#6d7ea8', rainFill: 'rgba(109,126,168,0.25)', heat: '#c9515a', heatFill: 'rgba(201,81,90,0.25)',
  hot: '#d9614f', cold: '#5f8fd9', previousGap: '#5f6b7a'
};
const UNITS = { temp: '°', rate: '°C/h', rain: ' mm', heat: '%' };
const charts = {};

const field = (buckets, name) => buckets.map(b => b[name]);
const signed = (value, digits = 1) => (value >= 0 ? '+' : '') + value.toFixed(digits);

function line(label, data, color, options = {}){
  return { label, data, borderColor: color, backgroundColor: 'transparent', pointRadius: 0, borderWidth: 1.6, spanGaps: true, ...options };
}
const bars = (label, data, color, fill, axis, unit) =>
  ({ label, data, type: 'bar', borderColor: color, backgroundColor: fill, borderWidth: 1, yAxisID: axis, unit });
const dots = (label, data, dates, color) =>
  ({ label, data, dates, borderColor: color, backgroundColor: color, pointRadius: 4, pointHoverRadius: 6, showLine: false, signed: true });

const xAxis = { ticks: { color: COLOR.muted, maxTicksLimit: 14 }, grid: { color: COLOR.grid } };
const yAxis = (title, range = {}) =>
  ({ ticks: { color: COLOR.muted }, grid: { color: COLOR.grid }, title: { display: true, text: title, color: COLOR.muted }, ...range });

// Une tranche sans mesure n'a pas de ligne dans l'infobulle. Selon le graphique, Chart.js donne null, undefined ou NaN.
export const hasValue = ({ parsed }) => Number.isFinite(parsed.y);

export function tooltipLabel({ dataset, parsed }){
  const value = dataset.signed ? signed(parsed.y) : parsed.y.toFixed(dataset.unit === UNITS.heat ? 0 : 1);
  return `${dataset.label}: ${value}${dataset.unit ?? UNITS.temp}`;
}

function draw(id, { labels, datasets, scales, title }){
  charts[id]?.destroy();
  charts[id] = new Chart(document.getElementById(id), {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      scales: { x: xAxis, ...scales },
      plugins: { legend: { labels: { color: COLOR.text } }, tooltip: { filter: hasValue, callbacks: { title, label: tooltipLabel } } }
    }
  });
}

const bucketTitle = period => items => items.length ? bucketLabel(period, items[0].dataIndex) : '';

export function drawTemperatures({ period, buckets, previous, scales, rainMax }){
  const trend = (name, label, color) =>
    line(label, movingAverage(field(buckets, name), period.trendWindow), color, { borderDash: [6, 4], hidden: true });
  const datasets = [
    line('Intérieur', field(buckets, 't_int'), COLOR.indoor),
    line('Extérieur', field(buckets, 't_ext'), COLOR.outdoor),
    trend('t_int', 'Tendance intérieur', COLOR.indoorTrend),
    trend('t_ext', 'Tendance extérieur', COLOR.outdoorTrend),
    bars('Pluie', field(buckets, 'rr1'), COLOR.rain, COLOR.rainFill, 'rain', UNITS.rain),
    bars('Chauffage actif', field(buckets, 'heatPct'), COLOR.heat, COLOR.heatFill, 'heat', UNITS.heat)
  ];
  if (previous) datasets.push(
    line('Intérieur (période préc.)', field(previous, 't_int'), COLOR.indoor, { borderDash: [4, 3], borderWidth: 1.2 }),
    line('Extérieur (période préc.)', field(previous, 't_ext'), COLOR.outdoor, { borderDash: [4, 3], borderWidth: 1.2 })
  );
  draw('chart-temp', {
    labels: period.labels, datasets, title: bucketTitle(period),
    scales: {
      y: yAxis('°C', scales.temp),
      rain: { ...yAxis('mm (log)', { min: 0.1, max: rainMax }), type: 'logarithmic', position: 'right', grid: { display: false } },
      heat: { display: false, min: 0, max: 100 }
    }
  });
}

export function drawHourlyProfile({ selection, scales }){
  const profile = hourlyProfile(selection);
  const labels = profile.map((_, h) => `${String(h).padStart(2, '0')}h`);
  draw('chart-hourly', {
    labels, title: items => items[0]?.label ?? '',
    datasets: [
      line('Intérieur (moy.)', field(profile, 't_int'), COLOR.indoor, { borderWidth: 2 }),
      line('Extérieur (moy.)', field(profile, 't_ext'), COLOR.outdoor, { borderWidth: 2 })
    ],
    scales: { y: yAxis('°C', scales.temp) }
  });
}

export function drawRates({ period, buckets, previous }){
  const smooth = (source, name) => movingAverage(field(source, name), period.rateWindow);
  const rate = { signed: true, unit: UNITS.rate };
  const datasets = [
    line('Vitesse intérieur', smooth(buckets, 'rateInt'), COLOR.indoor, { ...rate, borderWidth: 2 }),
    line('Vitesse extérieur', smooth(buckets, 'rateExt'), COLOR.outdoor, { ...rate, borderWidth: 1.3 })
  ];
  if (previous) datasets.push(
    line('Vitesse intérieur (préc.)', smooth(previous, 'rateInt'), COLOR.indoor, { ...rate, borderDash: [4, 3], borderWidth: 1 })
  );
  draw('chart-rate', { labels: period.labels, datasets, title: bucketTitle(period), scales: { y: yAxis('°C/h (lissé)') } });
}

// Une anomalie par tranche : la plus marquée, avec son heure exacte pour l'infobulle.
function strongestAnomalies(indoor, period, kind){
  const strongest = Array(period.count).fill(null);
  for (const row of indoor){
    if (row.anomalyKind !== kind) continue;
    const i = period.bucket(row.date);
    if (!strongest[i] || Math.abs(row.gap - row.expectedGap) > Math.abs(strongest[i].gap - strongest[i].expectedGap)) strongest[i] = row;
  }
  return { gaps: strongest.map(r => r?.gap ?? null), dates: strongest.map(r => r?.date ?? null) };
}

export function drawGap({ period, buckets, previous, selection, scales }){
  const gaps = field(buckets, 'gap');
  const hot = strongestAnomalies(selection.indoor, period, 'chaude');
  const cold = strongestAnomalies(selection.indoor, period, 'froide');
  const datasets = [
    line('Écart (int - ext)', gaps, COLOR.muted, { signed: true }),
    line('Tendance', movingAverage(gaps, period.trendWindow), COLOR.text, { signed: true, borderDash: [5, 4], hidden: true }),
    dots('Anomalie chaude', hot.gaps, hot.dates, COLOR.hot),
    dots('Anomalie froide', cold.gaps, cold.dates, COLOR.cold)
  ];
  if (previous) datasets.push(
    line('Écart (période préc.)', field(previous, 'gap'), COLOR.previousGap, { signed: true, borderDash: [2, 3], borderWidth: 1.2 })
  );
  const title = items => {
    const dated = items.find(item => item.dataset.dates?.[item.dataIndex]);
    if (!dated) return bucketTitle(period)(items);
    return dated.dataset.dates[dated.dataIndex].toLocaleString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' });
  };
  draw('chart-gap', { labels: period.labels, datasets, title, scales: { y: yAxis('°C', scales.gap) } });
}
