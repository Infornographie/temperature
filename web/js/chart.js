// Base commune des graphiques (Chart.js, chargé par index.html) : couleurs, séries, axes et infobulles.
import { degrees } from './formats.js';

// Une couleur par mesure, la même que sur l'appli Android. Palette vérifiée pour le daltonisme et le contraste.
export const COLOR = {
  text: '#e9e6dd', muted: '#a3abb8', grid: '#2b323d', surface: '#1e232b',
  indoor: '#cc8a2e', outdoor: '#0f9aa8', heat: '#d0434f', rain: '#4a6fc4', other: '#5a6472',
  hot: '#d9614f', cold: '#5f8fd9'
};
const PREVIOUS_ALPHA = '66';
const charts = {};

export const line = (label, data, color, options = {}) =>
  ({ label, data, borderColor: color, backgroundColor: color, pointRadius: 0, pointStyle: 'line', borderWidth: 2, ...options });
export const previousLine = (label, data, color) =>
  line(`${label} (avant)`, data, color, { borderDash: [4, 3], borderWidth: 1.2 });
export const bars = (label, data, color, format) =>
  ({ label, data, type: 'bar', pointStyle: 'rect', backgroundColor: color, borderRadius: 3, maxBarThickness: 32, categoryPercentage: 0.86, barPercentage: 0.92, format });
export const previousBars = (label, data, color, format) => bars(`${label} (avant)`, data, color + PREVIOUS_ALPHA, format);

export const valueAxis = (title, options = {}) =>
  ({ ticks: { color: COLOR.muted, maxTicksLimit: 9, includeBounds: false }, grid: { color: COLOR.grid }, title: { display: true, text: title, color: COLOR.muted }, ...options });

// Bande horizontale du graphique, graduée à droite. Les bandes se partagent la hauteur selon leur poids, de haut en bas.
export const bandAxis = (title, { weight, shown, ...options }) => valueAxis(title, {
  position: 'right', stack: 'bands', stackWeight: weight, beginAtZero: true, grid: { display: false }, border: { display: false },
  title: { display: shown, text: title, color: COLOR.muted }, ticks: { display: shown, color: COLOR.muted, maxTicksLimit: 4, autoSkip: false }, ...options
});

// Axe du temps : seules les tranches qui portent un repère ont une graduation.
const slotAxis = marks => ({
  ticks: { color: COLOR.muted, autoSkip: false, maxRotation: 0, callback: i => marks[i] },
  grid: { color: COLOR.grid, offset: false },
  afterBuildTicks: axis => { axis.ticks = axis.ticks.filter(tick => marks[tick.value]); }
});

// Une tranche sans mesure n'a pas de ligne dans l'infobulle. Selon le graphique, Chart.js donne null, undefined ou NaN.
export const hasValue = ({ parsed }) => Number.isFinite(parsed.y);

// Un point peut porter sa propre phrase (notes), sinon la valeur est écrite dans l'unité de sa série.
export function tooltipLabel({ dataset, dataIndex, parsed }){
  return dataset.notes?.[dataIndex] ?? `${dataset.label} : ${(dataset.format ?? degrees)(parsed.y)}`;
}

export function draw(id, { type = 'line', datasets, scales, title, legend = datasets.length > 1, interaction = { mode: 'index', intersect: false } }){
  charts[id]?.destroy();
  charts[id] = new Chart(document.getElementById(id), {
    type, data: { datasets },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false, interaction, scales,
      plugins: {
        legend: { display: legend, labels: { color: COLOR.text, usePointStyle: true, pointStyleWidth: 22, boxHeight: 7 } },
        tooltip: { filter: hasValue, callbacks: { title, label: tooltipLabel } }
      }
    }
  });
}

// Graphique dont l'axe horizontal suit les tranches d'une période. Les données de la période d'avant,
// parfois plus longue d'un jour ou deux, sont coupées à la même longueur.
export function drawSlots(id, slots, { datasets, y, bands = {} }){
  const fitted = datasets.map(d => ({ ...d, data: d.data.slice(0, slots.marks.length) }));
  draw(id, {
    datasets: fitted, scales: { x: { ...slotAxis(slots.marks), type: 'category', labels: slots.names }, y, ...bands },
    title: items => items.length ? slots.names[items[0].dataIndex] : ''
  });
}