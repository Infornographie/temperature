// Lancer avec : node --test "tests/*.test.js"
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMeasures } from '../web/js/measures.js';
import { markAnomalies } from '../web/js/anomalies.js';
import { aggregate, getPeriod, selectPeriod, shiftDate } from '../web/js/periods.js';
import { periodScales, rainScales } from '../web/js/scales.js';
import { mean, sum } from '../web/js/stats.js';
import { hasValue, tooltipLabel } from '../web/js/charts.js';

const at = (y, m, d, h = 0, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s).getTime() / 1000;
const build = (netatmo, meteo) => buildMeasures(netatmo, meteo, () => true);
const inside = (t_int, on = 0) => ({ t_int, boiler_on: on, boiler_off: 600 - on });

test('la pluie d\'une heure ne compte qu\'une fois, même avec deux relevés Netatmo', () => {
  const measures = build(
    { [at(2026, 12, 1, 10)]: inside(19), [at(2026, 12, 1, 10, 30)]: inside(19) },
    { [at(2026, 12, 1, 10)]: { t_ext: '5.0', rr1: '1.4' }, [at(2026, 12, 1, 11)]: { t_ext: '6.0', rr1: '0.2' } });
  const period = getPeriod('day', new Date(2026, 11, 1));
  assert.equal(sum(aggregate(selectPeriod(measures, period), period).map(b => b.rr1)).toFixed(1), '1.6');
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

test('le chauffage est une moyenne de parts de temps', () => {
  const { indoor } = build({ [at(2026, 12, 1, 6)]: inside(18, 600), [at(2026, 12, 1, 6, 30)]: inside(18, 0) }, {});
  assert.equal(mean(indoor.map(r => r.heatShare)), 0.5);
});

test('un mois après le 31 janvier tombe en février', () => {
  assert.equal(shiftDate('month', new Date(2027, 0, 31), 1).getMonth(), 1);
  assert.equal(shiftDate('year', new Date(2028, 1, 29), 1).getMonth(), 1);
});

test('les tranches couvrent la période, y compris au changement d\'heure', () => {
  for (const day of [new Date(2026, 9, 25), new Date(2027, 2, 28)]){
    const period = getPeriod('day', day);
    assert.equal(period.count, 48);
    assert.equal(period.bucket(new Date(period.end - 1000)), 47);
  }
  assert.equal(getPeriod('week', new Date(2026, 11, 27)).start.getDate(), 21);
});

test('l\'échelle de l\'année englobe l\'été', () => {
  const measures = build({ [at(2026, 8, 19, 18)]: inside(35.1), [at(2026, 12, 9, 4)]: inside(15.8) }, {});
  assert.equal(periodScales(measures, getPeriod('year', new Date(2026, 0, 1))).temp.max, 37);
  assert.equal(periodScales(measures, getPeriod('day', new Date(2026, 11, 9))).temp.max, 17);
});

test('l\'échelle de pluie couvre la tranche la plus arrosée', () => {
  const { weather } = build({}, { [at(2026, 12, 1, 1)]: { rr1: 10 }, [at(2026, 12, 1, 2)]: { rr1: 10 } });
  const scales = rainScales(weather);
  assert.equal(scales.day, 12);
  assert.equal(scales.month, 23);
});

test('l\'infobulle ignore les tranches vides, quelle que soit leur forme', () => {
  for (const y of [null, undefined, NaN]) assert.equal(hasValue({ parsed: { y } }), false);
  assert.equal(hasValue({ parsed: { y: 0 } }), true);
  assert.equal(tooltipLabel({ dataset: { label: 'Chauffage actif', unit: '%' }, parsed: { y: 42.4 } }), 'Chauffage actif: 42%');
});

test('un écart franchement inhabituel est signalé', () => {
  const netatmo = {}, meteo = {};
  for (let i = 0; i < 40; i++){
    const t = at(2026, 12, 1) + i * 3600;
    meteo[t] = { t_ext: 5 };
    netatmo[t] = inside(i === 20 ? 26 : 19 + (i % 2) * 0.2);
  }
  const { indoor } = build(netatmo, meteo);
  markAnomalies(indoor);
  assert.deepEqual(indoor.filter(r => r.anomalyKind).map(r => r.anomalyKind), ['chaude']);
});
