// Panneaux de chiffres : cartes, tableau jour / nuit, listes d'anomalies.
import { extremes, mean, sum } from './stats.js';

const show = (value, digits = 1, unit = '') => value === null ? '—' : value.toFixed(digits) + unit;
const showSigned = (value, unit = '') => value === null ? '—' : (value >= 0 ? '+' : '') + value.toFixed(1) + unit;
const shortDate = date => date.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const fill = (id, html) => { document.getElementById(id).innerHTML = html; };

const card = ([label, value]) => `<div class="stat-card"><div class="val">${value}</div><div class="lbl">${label}</div></div>`;

export function showStats({ indoor, weather }){
  const heat = mean(indoor.map(r => r.heatShare));
  const count = kind => indoor.filter(r => r.anomalyKind === kind).length;
  fill('stat-grid', [
    ['Temp. intérieure moy.', show(mean(indoor.map(r => r.t_int)), 1, '°C')],
    ['Temp. extérieure moy.', show(mean(weather.map(r => r.t_ext)), 1, '°C')],
    ['Écart moyen', showSigned(mean(indoor.map(r => r.gap)), '°')],
    ['Pluie cumulée', show(weather.length ? sum(weather.map(r => r.rr1)) : null, 1, ' mm')],
    ['Chauffage actif', show(heat === null ? null : heat * 100, 0, '%')],
    ['Anomalies chaudes', count('chaude')],
    ['Anomalies froides', count('froide')]
  ].map(card).join(''));

  const extreme = (label, row, name) => [row ? `${label} — ${shortDate(row.date)}` : label, show(row ? row[name] : null, 1, '°C')];
  const inside = extremes(indoor, 't_int'), outside = extremes(weather, 't_ext');
  fill('minmax-grid', [
    extreme('Min intérieur', inside.min, 't_int'),
    extreme('Max intérieur', inside.max, 't_int'),
    extreme('Min extérieur', outside.min, 't_ext'),
    extreme('Max extérieur', outside.max, 't_ext')
  ].map(card).join(''));
}

export function showDayNight({ indoor, weather }){
  const average = (rows, name, isDay) => mean(rows.filter(r => r.isDay === isDay).map(r => r[name]));
  const row = (label, rows, name, isRate) => {
    const day = average(rows, name, true), night = average(rows, name, false);
    const format = isRate ? showSigned : v => show(v, 1, '°');
    const difference = isRate || day === null || night === null ? '—' : showSigned(day - night, '°');
    return `<tr class="${isRate ? 'secondary' : ''}"><td>${label}</td><td>${format(day)}</td><td>${format(night)}</td><td>${difference}</td></tr>`;
  };
  fill('daynight-body', [
    row('Intérieur', indoor, 't_int', false),
    row('Extérieur', weather, 't_ext', false),
    row('Vitesse intérieur (°C/h)', indoor, 'rateInt', true),
    row('Vitesse extérieur (°C/h)', weather, 'rateExt', true)
  ].join(''));
}

export function showAnomalies({ indoor }){
  const list = kind => indoor.filter(r => r.anomalyKind === kind).reverse().map(r =>
    `<div>${shortDate(r.date)} — ext ${show(r.t_ext)}°C, int ${show(r.t_int)}°C, écart ${showSigned(r.gap)}° (attendu ~${show(r.expectedGap)}°)</div>`
  ).join('') || 'Aucune sur cette période.';
  fill('anomaly-hot', list('chaude'));
  fill('anomaly-cold', list('froide'));
}
