// Lancer avec : node --test "tests/*.test.js"
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMeasures } from '../web/js/measures.js';
import { findEpisodes } from '../web/js/anomalies.js';
import { compareSimilarDays, dailyRows } from '../web/js/days.js';
import { getPeriod, select, shiftDate, slice } from '../web/js/periods.js';
import { previousPeriod, summarize } from '../web/js/summary.js';
import { periodScales } from '../web/js/scales.js';
import { fillSingleGaps, sum } from '../web/js/stats.js';
import { duration } from '../web/js/formats.js';
import { hasValue, tooltipLabel } from '../web/js/chart.js';

const at = (y, m, d, h = 0, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s).getTime() / 1000;
const build = (netatmo, meteo) => buildMeasures(netatmo, meteo, () => true);
const inside = (t_int, on = 0, sp_temp = 19) => ({ t_int, sp_temp, boiler_on: on, boiler_off: 600 - on });

test('la pluie d\'une heure ne compte qu\'une fois, même avec deux relevés Netatmo', () => {
  const measures = build(
    { [at(2026, 12, 1, 10)]: inside(19), [at(2026, 12, 1, 10, 30)]: inside(19) },
    { [at(2026, 12, 1, 10)]: { t_ext: '5.0', rr1: '1.4' }, [at(2026, 12, 1, 11)]: { t_ext: '6.0', rr1: '0.2' } });
  const { start, end } = getPeriod('day', new Date(2026, 11, 1));
  assert.equal(summarize(select(measures, start, end)).rain.toFixed(1), '1.6');
});
test('deux relevés espacés d\'une seconde ne donnent pas de vitesse', () => {
  const t = at(2026, 12, 1, 9, 30);
  const { indoor } = build({ [t]: inside(19.5), [t + 1]: inside(19.3), [t + 1801]: inside(19.8) }, {});
  assert.equal(indoor[1].rateInt, null);
  assert.equal(indoor[2].rateInt.toFixed(1), '1.0');
});

test('la température extérieure est interpolée entre deux heures, mais pas à travers un grand trou', () => {
  const meteo = { [at(2026, 12, 1, 10)]: { t_ext: 4 }, [at(2026, 12, 1, 11)]: { t_ext: 6 }, [at(2026, 12, 1, 20)]: { t_ext: 0 } };
  const { indoor } = build({ [at(2026, 12, 1, 10, 30)]: inside(20), [at(2026, 12, 1, 15)]: inside(20) }, meteo);
  assert.equal(indoor[0].t_ext, 5);
  assert.equal(indoor[1].t_ext, null);
  assert.equal(indoor[1].gap, null);
});

test('une mesure absente reste absente au lieu de devenir zéro', () => {
  const { weather, indoor } = build({ [at(2026, 12, 1, 10)]: { t_int: null } }, { [at(2026, 12, 1, 10)]: { t_ext: '', rr1: '' } });
  assert.equal(weather[0].t_ext, null);
  assert.equal(indoor.length, 0);
});

test('une demi-heure de chauffe à moitié compte un quart d\'heure', () => {
  const measures = build({ [at(2026, 12, 1, 6)]: inside(18, 300), [at(2026, 12, 1, 6, 30)]: inside(18, 600) }, {});
  assert.equal(summarize(measures).heatHours, 0.75);
  assert.equal(summarize(measures).heatHoursPerDay, 18);
});

test('la consigne hors gel compte comme un chauffage éteint', () => {
  const { indoor } = build({ [at(2026, 8, 1, 6)]: inside(28, 0, 7), [at(2026, 12, 1, 6)]: inside(18, 0, 16) }, {});
  assert.deepEqual(indoor.map(r => r.setpoint), [null, 16]);
});

test('la vitesse ignore une demi-heure chauffée', () => {
  const { indoor } = build({
    [at(2026, 12, 1, 6)]: inside(18, 600), [at(2026, 12, 1, 6, 30)]: inside(19), [at(2026, 12, 1, 7)]: inside(18.8) }, {});
  assert.deepEqual(indoor.map(r => r.rateInt?.toFixed(1)), [undefined, undefined, '-0.4']);
});
test('un mois après le 31 janvier tombe en février', () => {
  assert.equal(shiftDate('month', new Date(2027, 0, 31), 1).getMonth(), 1);
  assert.equal(shiftDate('year', new Date(2028, 1, 29), 1).getMonth(), 1);
});

test('les tranches couvrent la période, y compris au changement d\'heure', () => {
  for (const day of [new Date(2026, 9, 25), new Date(2027, 2, 28)]){
    const period = getPeriod('day', day);
    assert.equal(period.fine.count, 48);
    assert.equal(period.fine.index(new Date(period.end - 1000)), 47);
    assert.equal(period.coarse.count, 24);
  }
  assert.equal(getPeriod('week', new Date(2026, 11, 27)).start.getDate(), 21);
  assert.equal(getPeriod('year', new Date(2026, 11, 27)).fine.count, 365);
  assert.equal(getPeriod('year', new Date(2026, 11, 27)).coarse.count, 12);
});

test('l\'échelle de l\'année englobe l\'été, et toute échelle la consigne', () => {
  const measures = build({ [at(2026, 8, 19, 18)]: inside(35.1), [at(2026, 12, 9, 4)]: inside(15.8) }, {});
  assert.equal(periodScales(measures, getPeriod('year', new Date(2026, 0, 1))).temp.max, 37);
  assert.equal(periodScales(measures, getPeriod('day', new Date(2026, 11, 9))).temp.max, 20);
});

test('la pluie de minuit reste dans la première tranche, une tranche sans mesure vaut null', () => {
  const { weather } = build({}, { [at(2026, 12, 1)]: { rr1: 1 }, [at(2026, 12, 1, 1)]: { rr1: 1.4 }, [at(2026, 12, 1, 15)]: { rr1: 0.2 } });
  const rain = slice(weather, getPeriod('day', new Date(2026, 11, 1)).coarse, 'rr1', sum, row => new Date(row.date - 1000));
  assert.deepEqual([rain[0], rain[1], rain[14]], [2.4, null, 0.2]);
});

test('un vide isolé est comblé, un vrai trou reste visible', () => {
  assert.deepEqual(fillSingleGaps([1, null, 3, null, null, 5, null]), [1, 2, 3, null, null, 5, null]);
});

test('une période en cours se compare au même stade de la précédente, si elle a été mesurée en entier', () => {
  const points = { [at(2026, 12, 14)]: inside(20), [at(2026, 12, 19, 10)]: inside(10), [at(2026, 12, 22, 10)]: inside(18) };
  const week = getPeriod('week', new Date(2026, 11, 22));
  assert.equal(summarize(previousPeriod(build(points, {}), week).selection).indoorMean, 20);
  const later = build({ ...points, [at(2026, 12, 29, 10)]: inside(18) }, {});
  assert.equal(summarize(previousPeriod(later, week).selection).indoorMean, 15);
  assert.equal(previousPeriod(build({ [at(2026, 12, 16)]: inside(20), [at(2026, 12, 22)]: inside(18) }, {}), week), null);
});

test('l\'infobulle ignore les tranches vides, quelle que soit leur forme', () => {
  for (const y of [null, undefined, NaN]) assert.equal(hasValue({ parsed: { y } }), false);
  assert.equal(hasValue({ parsed: { y: 0 } }), true);
  assert.equal(tooltipLabel({ dataset: { label: 'Chauffage', format: duration }, dataIndex: 0, parsed: { y: 5.5 } }), 'Chauffage : 5 h 30');
});

// Des journées complètes à 5 °C dehors ; change modifie un relevé selon le jour et la demi-heure.
function steadyDays(count, change){
  const netatmo = {}, meteo = {};
  for (let i = 0; i < count * 48; i++){
    const t = at(2026, 12, 1) + i * 1800;
    if (i % 2 === 0) meteo[t] = { t_ext: 5 };
    netatmo[t] = change(Math.floor(i / 48), i % 48) ?? inside(19 + (i % 2) * 0.2);
  }
  return build(netatmo, meteo);
}

test('des relevés voisins forment un seul épisode', () => {
  const episodes = findEpisodes(steadyDays(8, (day, slot) => day === 3 && slot >= 28 && slot < 32 ? inside(slot === 30 ? 27 : 26) : null).indoor);
  assert.equal(episodes.length, 1);
  assert.deepEqual([episodes[0].kind, episodes[0].readings, episodes[0].peak.t_int], ['chaude', 4, 27]);
});

test('une chaleur due au chauffage ou un froid demandé ne sont pas des anomalies', () => {
  const during = (day, slot) => day === 3 && slot >= 28 && slot < 32;
  assert.deepEqual(findEpisodes(steadyDays(8, (day, slot) => during(day, slot) ? inside(26, 600) : null).indoor), []);
  assert.deepEqual(findEpisodes(steadyDays(8, (day, slot) => during(day, slot) ? inside(15, 0, 15) : null).indoor), []);
  assert.equal(findEpisodes(steadyDays(8, (day, slot) => during(day, slot) ? inside(15) : null).indoor)[0].kind, 'froide');
});

test('un jour se compare aux autres jours de même météo', () => {
  const days = dailyRows(steadyDays(6, day => inside(19, day === 2 ? 300 : 150)));
  const isShown = date => date.getDate() === 3;
  assert.deepEqual(compareSimilarDays(days, isShown, 'outdoorMean', 'heatHours'), { actual: 12, usual: 6, days: 1 });
  assert.equal(compareSimilarDays(days.slice(0, 4), date => date.getDate() <= 2, 'outdoorMean', 'heatHours'), null);
});