// Point d'entrée : échanges avec le serveur, navigation entre périodes, rafraîchissement de la page.
import { buildMeasures } from './measures.js';
import { markAnomalies } from './anomalies.js';
import { daylightAt } from './sun.js';
import { aggregate, getPeriod, periodLabel, selectPeriod, shiftDate } from './periods.js';
import { periodScales, rainScales } from './scales.js';
import { drawGap, drawHourlyProfile, drawRates, drawTemperatures } from './charts.js';
import { showAnomalies, showDayNight, showStats } from './panels.js';

const $ = id => document.getElementById(id);
const tabs = [...document.querySelectorAll('.period-tabs .tab')];

let config = {};
let measures = { indoor: [], weather: [] };
let rainMax = {};
let periodType = 'week';
let anchor = new Date();   // une date à l'intérieur de la période affichée

async function request(path, options){
  const response = await fetch(path, options);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}
const post = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body ?? {}) });

const setMessage = text => { $('msg').textContent = text; };

function applyConfig(next){
  config = next;
  $('home-name').textContent = document.title = config.home_name;
  $('st-netatmo').textContent = config.netatmo_connected ? 'connecté' : 'non connecté';
  $('st-meteo').textContent = config.meteofrance_configured ? 'configuré' : 'non configuré';
  $('st-collect').textContent = config.collect_status;
  $('st-backup').textContent = config.backup_status;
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
  markAnomalies(measures.indoor);
  rainMax = rainScales(measures.weather);
  anchor = measures.indoor.at(-1)?.date ?? measures.weather.at(-1)?.date ?? new Date();
  render();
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

function render(){
  for (const tab of tabs) tab.classList.toggle('active', tab.dataset.type === periodType);
  $('st-points').textContent = measures.indoor.length + measures.weather.length;

  const period = getPeriod(periodType, anchor);
  $('period-label').textContent = periodLabel(period);
  const selection = selectPeriod(measures, period);
  const buckets = aggregate(selection, period);
  const scales = periodScales(measures, period);
  let previous = null;
  if ($('compare-toggle').checked){
    const before = getPeriod(periodType, shiftDate(periodType, period.start, -1));
    previous = aggregate(selectPeriod(measures, before), before);
  }

  showStats(selection);
  showDayNight(selection);
  showAnomalies(selection);
  drawTemperatures({ period, buckets, previous, scales, rainMax: rainMax[periodType] });
  drawHourlyProfile({ selection, scales });
  drawRates({ period, buckets, previous });
  drawGap({ period, buckets, previous, selection, scales });
}

const guarded = action => () => action().catch(error => setMessage(`Erreur : ${error.message}`));
const move = step => () => { anchor = shiftDate(periodType, anchor, step); render(); };

$('save-config').addEventListener('click', guarded(saveConfig));
$('connect-netatmo').addEventListener('click', guarded(async () => { await saveConfig(); location.href = '/auth/netatmo/start'; }));
$('refresh-btn').addEventListener('click', guarded(refresh));
$('reload-btn').addEventListener('click', guarded(loadMeasures));
$('previous').addEventListener('click', move(-1));
$('next').addEventListener('click', move(1));
$('compare-toggle').addEventListener('change', render);
for (const tab of tabs) tab.addEventListener('click', () => { periodType = tab.dataset.type; render(); });

guarded(async () => { applyConfig(await request('/api/config')); await loadMeasures(); })();
