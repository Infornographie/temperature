// Point d'entrée : échanges avec le serveur, navigation entre périodes, rafraîchissement de la page.
import { buildMeasures } from './measures.js';
import { findEpisodes } from './anomalies.js';
import { compareSimilarDays, dailyRows } from './days.js';
import { daylightAt } from './sun.js';
import { contains, getPeriod, periodLabel, select, shiftDate } from './periods.js';
import { measuredSpan, previousPeriod, summarize } from './summary.js';
import { periodScales } from './scales.js';
import { duration, degrees } from './formats.js';
import { COLOR } from './chart.js';
import { drawGap, drawHeating, drawHourlyProfile, drawMain, drawRain, drawRates, drawSimilarDays } from './charts.js';
import { showCoverage, showDayNight, showEpisodes, showSimilarSummer, showSimilarWinter, showStats } from './panels.js';

const WATCH_INTERVAL = 5 * 60 * 1000;   // la collecte automatique passe toutes les heures
const HOT_DAY = 25;                     // °C dehors, à partir de là une journée met les protections à l'épreuve

const $ = id => document.getElementById(id);
const tabs = [...document.querySelectorAll('.period-tabs .tab')];

let config = {};
let measures = { indoor: [], weather: [] };
let days = [];
let episodes = [];
let periodType = 'week';
let anchor = null;   // une date à l'intérieur de la période affichée, null pour suivre les dernières mesures

async function request(path, options){
  const response = await fetch(path, options);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}
const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body ?? {}) });

const setMessage = text => { $('msg').textContent = text; };

function showStatus(next){
  config = next;
  $('st-netatmo').textContent = config.netatmo_connected ? 'connecté' : 'non connecté';
  $('st-meteo').textContent = config.meteofrance_configured ? 'configuré' : 'non configuré';
  $('st-collect').textContent = config.collect_status;
  $('st-backup').textContent = config.backup_status;
}

function applyConfig(next){
  showStatus(next);
  $('home-name').textContent = document.title = config.home_name;
  for (const input of document.querySelectorAll('[data-config]')) input.value = config[input.dataset.config] ?? '';
}

async function saveConfig(){
  const changes = {};
  for (const input of document.querySelectorAll('[data-config]')) changes[input.dataset.config] = input.value.trim();
  await post('/api/config', changes);
  applyConfig(await post('/api/backup'));
  setMessage('Configuration enregistrée.');
}

async function loadMeasures(){
  const [netatmo, meteo] = await Promise.all([request('/api/data/netatmo'), request('/api/data/meteofrance')]);
  measures = buildMeasures(netatmo.points, meteo.points, daylightAt(Number(config.latitude), Number(config.longitude)));
  days = dailyRows(measures);
  episodes = findEpisodes(measures.indoor);
  render();
}

// Une page laissée ouverte affiche seule les mesures de la collecte automatique.
async function watchCollect(){
  const seen = config.collect_status;
  showStatus(await request('/api/config'));
  if (config.collect_status !== seen) await loadMeasures();
}

async function refresh(){
  $('refresh-btn').disabled = true;
  setMessage('Récupération des nouveaux points...');
  // Une source en panne n'empêche pas l'autre d'avancer.
  const results = [];
  for (const [name, path] of [['Netatmo', '/api/refresh/netatmo'], ['Météo-France', '/api/refresh/meteofrance']]){
    try { results.push(`${name} : +${(await post(path)).new_points} points`); }
    catch (error) { results.push(`${name} : erreur, ${error.message}`); }
  }
  applyConfig(await post('/api/backup'));
  setMessage(results.join(' — '));
  $('refresh-btn').disabled = false;
  await loadMeasures();
}

const latest = () => measuredSpan(measures)?.last ?? new Date();

function render(){
  for (const tab of tabs) tab.classList.toggle('active', tab.dataset.type === periodType);
  $('st-points').textContent = measures.indoor.length + measures.weather.length;

  const period = getPeriod(periodType, anchor ?? latest());
  $('period-label').textContent = periodLabel(period);
  const isShown = date => contains(period, date);
  const wantsComparison = $('compare-toggle').checked;
  const view = {
    period,
    selection: select(measures, period.start, period.end),
    previous: wantsComparison ? previousPeriod(measures, period) : null,
    scales: periodScales(measures, period),
    episodes: episodes.filter(e => isShown(e.peak.date))
  };
  const now = summarize(view.selection);

  showStats({ now, before: view.previous && summarize(view.previous.selection), period, episodes: view.episodes });
  showCoverage({ period, span: measuredSpan(measures), wantsComparison, previous: view.previous });
  drawMain(view);
  drawRates(view);
  drawGap(view);
  showDayNight(view.selection);
  showEpisodes(view.episodes);

  // Les panneaux sans objet pour la période (chauffage en été, canicule en hiver) sont masqués.
  // Un graphique se dessine à la taille de son panneau : l'afficher d'abord.
  const showIf = (id, shown, fill) => { $(id).hidden = !shown; if (shown) fill(); };
  const shownDays = days.filter(d => isShown(d.date));
  // Le graphique principal montre déjà chauffage et pluie. Leurs totaux n'ajoutent rien un jour ou un mois,
  // où les tranches sont presque les mêmes, sauf pour comparer.
  const totals = periodType === 'week' || periodType === 'year' || view.previous;
  showIf('panel-heat', now.heatingOn && totals, () => drawHeating(view));
  showIf('panel-rain', totals, () => drawRain(view));
  showIf('panel-hourly', periodType !== 'day', () => drawHourlyProfile(view));
  showIf('panel-similar-winter', shownDays.some(d => d.heatHours !== null), () => {
    showSimilarWinter(compareSimilarDays(days, isShown, 'outdoorMean', 'heatHours'));
    drawSimilarDays('chart-similar-winter', { days, isShown, x: 'outdoorMean', y: 'heatHours', color: COLOR.heat, format: duration,
      xTitle: 'extérieur moyen du jour (°C)', yTitle: 'heures de chauffe' });
  });
  showIf('panel-similar-summer', shownDays.some(d => d.outdoorMax >= HOT_DAY), () => {
    const hotDays = days.filter(d => d.outdoorMax >= HOT_DAY);
    showSimilarSummer(compareSimilarDays(hotDays, isShown, 'outdoorMax', 'indoorMax'));
    drawSimilarDays('chart-similar-summer', { days: hotDays, isShown, x: 'outdoorMax', y: 'indoorMax', color: COLOR.indoor, format: degrees,
      xTitle: 'maximum extérieur du jour (°C)', yTitle: 'maximum intérieur (°C)' });
  });
}

const guarded = action => () => action().catch(error => setMessage(`Erreur : ${error.message}`));
const move = step => () => { anchor = shiftDate(periodType, anchor ?? latest(), step); render(); };

$('save-config').addEventListener('click', guarded(saveConfig));
$('connect-netatmo').addEventListener('click', guarded(async () => { await saveConfig(); location.href = '/auth/netatmo/start'; }));
$('refresh-btn').addEventListener('click', guarded(refresh));
$('latest').addEventListener('click', () => { anchor = null; render(); });
$('previous').addEventListener('click', move(-1));
$('next').addEventListener('click', move(1));
$('compare-toggle').addEventListener('change', render);
for (const tab of tabs) tab.addEventListener('click', () => { periodType = tab.dataset.type; render(); });

guarded(async () => {
  applyConfig(await request('/api/config'));
  $('config').open = !(config.netatmo_connected && config.meteofrance_configured);
  await loadMeasures();
  setInterval(guarded(watchCollect), WATCH_INTERVAL);
})();
