const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const extension = path.join(__dirname, '..', 'Ogame UI++');

function loadPageScript (file, globals = {}) {
  const context = vm.createContext({ ...globals });
  context.window = context;
  const makeElement = () => ({});
  context.document = {
    createElement: makeElement,
    querySelector: () => ({ content: '123' }),
    head: {
      appendChild (script) {
        script.parentNode = { removeChild () {} };
        vm.runInContext(script.textContent, context, { filename: file });
      }
    }
  };
  vm.runInContext(fs.readFileSync(path.join(extension, file), 'utf8'), context, { filename: file });
  return context;
}

const plain = value => JSON.parse(JSON.stringify(value));
const key = 'og-enhancements-123';
const backup = key + '-recovery';

function savedConfig (entries, failBackup = false) {
  const data = new Map(Object.entries(entries));
  const localStorage = {
    get length () { return data.size; },
    getItem: name => data.get(name) ?? null,
    key: index => [...data.keys()][index],
    removeItem: name => data.delete(name),
    setItem (name, value) {
      if (failBackup && name.startsWith(backup)) throw new Error('Storage quota');
      data.set(name, value);
    }
  };
  const page = loadPageScript('src/utils/persistent-config.js', { localStorage });
  return { data, page };
}

test('recovers malformed JSON and invalid root values while preserving the original', () => {
  for (const raw of ['{broken', '', 'null', '[]', '"settings"']) {
    const { data, page } = savedConfig({ [key]: raw, [backup]: 'previous backup' });
    page.config = page._getConfig();
    assert.deepEqual(plain(page.config), {});
    assert.equal(data.get(key), raw);
    page.config.language = 'it';
    page._saveConfig();
    assert.equal(data.get(backup), 'previous backup');
    assert.equal(data.get(backup + '-1'), raw);
    assert.deepEqual(JSON.parse(data.get(key)), { language: 'it' });
  }
});

test('keeps intact preferences and planets when other settings are damaged', () => {
  const raw = JSON.stringify({
    language: 'it', features: { stats: false }, universe: true, tradeRate: [0, 3, 1],
    my: { planets: { good: { coords: [1, 2, 3] }, corrupt: null } }
  });
  const { data, page } = savedConfig({ [key]: raw });
  page.config = page._getConfig();
  page._saveConfig();
  assert.deepEqual(plain(page.config), {
    language: 'it', features: { stats: false }, my: { planets: { good: { coords: [1, 2, 3] } } }
  });
  assert.equal(data.get(backup), raw);
});

test('leaves the corrupt configuration in place if its backup cannot be written', () => {
  const { data, page } = savedConfig({ [key]: '{broken' }, true);
  page.config = page._getConfig();
  page.config.language = 'it';
  page._saveConfig();
  assert.equal(data.get(key), '{broken');
});

test('migrates old settings without replacing an account configuration', () => {
  const legacy = 'og-enhancements';
  const current = savedConfig({ [legacy]: '{"language":"en"}', [key]: '{"language":"it"}' });
  assert.equal(current.page._getConfig().language, 'it');
  assert.equal(current.data.get(legacy), '{"language":"en"}');
  const migrated = savedConfig({ [legacy]: '{"language":"it","features":{"stats":false}}' });
  assert.equal(migrated.page._getConfig().features.stats, false);
  assert.deepEqual(JSON.parse(migrated.data.get(key)), { language: 'it', features: { stats: false } });
  assert.equal(migrated.data.has(legacy), false);
});

test('removes only the current account’s backups on an explicit full reset', () => {
  const other = 'og-enhancements-321-recovery';
  const { data, page } = savedConfig({ [key]: '{}', [backup]: '{bad', [backup + '-1']: '[]', [other]: 'null' });
  page._resetConfig();
  assert.equal(data.get(key), '{}');
  assert.equal(data.has(backup), false);
  assert.equal(data.has(backup + '-1'), false);
  assert.equal(data.get(other), 'null');
});

const worth = { metal: 1, crystal: 2, deuterium: 3 };

test('calculates planet, moon and storage figures from one observation time', () => {
  const { uipp_statsModel: model } = loadPageScript('src/utils/stats-model.js');
  const planet = {
    moon: 'moon', resources: {
      lastUpdate: 1000,
      metal: { now: 90, max: 100, prod: 2, level: 4 },
      crystal: { now: 101, max: 100, prod: 1, level: 2 },
      deuterium: { now: 25, max: 100, prod: 0, level: 0 }
    }
  };
  const { stats, rows, fullIn } = model.summarizePlanets([planet], { moon: { resources: { metal: { now: 20 } } } }, 4000);
  assert.deepEqual(plain(stats.current), { metal: 116, crystal: 101, deuterium: 25 });
  assert.deepEqual(plain(rows[0].current), { metal: 96, crystal: 101, deuterium: 25 });
  assert.equal(fullIn.metal[0].time, 2);
  assert.equal(fullIn.crystal[0].time, 0);
  assert.equal(fullIn.deuterium[0].time, Infinity);
  assert.equal(model.summarizePlanets([planet], {}, 4000).stats.current.metal, 96);
});

test('excludes work already in progress from the construction budget', () => {
  const { uipp_statsModel: model } = loadPageScript('src/utils/stats-model.js');
  const selected = [
    { totalCost: [100, 25, 0] },
    { inprog: true, totalCost: [1000, 1000, 1000] },
    { astroCost: [10, 5, 10] }
  ];
  assert.deepEqual(plain(model.simulatedConstruction(selected, worth, 10)), {
    costs: [110, 30, 10], seconds: 20
  });
});

test('computes payback and seven-day gains from resources, queues and construction time', () => {
  const { uipp_upgradePlanner: planner } = loadPageScript('src/utils/upgrade-planner.js');
  const plan = {
    mine: 'metal', gain: 2, energy: 5, energyBalance: 20, costs: { metal: 100, crystal: 0, deuterium: 0 },
    unavailable: false, requiredLevels: [], duration: 40
  };
  const balances = { metal: { now: 0, max: 500, prod: 2 } };
  const result = planner.compareProduction({}, plan, {
    balances: { ...balances, crystal: { now: 0, max: 500, prod: 0 }, deuterium: { now: 0, max: 500, prod: 0 } },
    slot: { seconds: 60 }, worth
  });
  assert.equal(result.start, 60);
  assert.equal(result.payback, 50);
  assert.equal(result.extraSeconds, 7 * 86400 - 100);
  assert.equal(result.extraWorth, result.extraSeconds * 2);
});

function transportFixture () {
  const { uipp_upgradePlanner: planner } = loadPageScript('src/utils/upgrade-planner.js');
  const formulas = loadPageScript('src/utils/formulas.js');
  const settings = { universe: { speedFleet: 2 }, combustionDrive: 6 };
  const { uipp_transportPlanner: transport } = loadPageScript('src/utils/transport-planner.js', {
    uipp_upgradePlanner: planner,
    uipp_getDistance: formulas.uipp_getDistance,
    uipp_getFlightTime: formulas.uipp_getFlightTime,
    config: settings
  });
  const now = 10000000;
  const stock = (amount, prod = 0, max = 5000000) => ({ now: amount, max, prod });
  const source = {
    name: 'Colonia', coords: [1, 2, 4], resources: {
      lastUpdate: now, metal: stock(2200000), crystal: stock(0), deuterium: stock(10000)
    }
  };
  return {
    transport, settings, source, stock,
    scenario: {
      sources: [source], target: { coords: [1, 2, 3], isMoon: false },
      balances: { metal: stock(0, 100), crystal: stock(0), deuterium: stock(0) },
      costs: { metal: 2000000, crystal: 0, deuterium: 0 }, earliest: 2400, localStart: 20000,
      reserve: { metal: 400000, crystal: 0, deuterium: 1500 }, now
    }
  };
}

test('a transport counts production and queue time concurrently and saves reserves and fuel', () => {
  const { transport, scenario, source } = transportFixture();
  const { option } = transport.compare(scenario);
  assert.equal(option.source, source);
  assert.equal(option.outbound, 1607);
  assert.equal(option.start, 2400);
  assert.equal(option.load.metal, 1760000);
  assert.equal(option.cargo, 71);
  assert.equal(option.fuel, 427);
  assert.ok(source.resources.metal.now - option.load.metal >= scenario.reserve.metal);
  assert.ok(source.resources.deuterium.now - option.fuel >= scenario.reserve.deuterium);
  const fuelLimited = transport.compare({ ...scenario, reserve: { ...scenario.reserve, deuterium: 10000 } });
  assert.equal(fuelLimited.status, 'NONE');
});

test('a partial delivery can reduce the wait without inventing stock produced since the last reading', () => {
  const { transport, scenario, source, stock } = transportFixture();
  source.resources.metal = stock(900000, 100);
  source.resources.lastUpdate = scenario.now - 100000;
  const { option } = transport.compare(scenario);
  assert.equal(option.load.metal, 500000);
  assert.equal(option.start, 15000);
  assert.equal(option.seenAt, source.resources.lastUpdate);
});

test('a transport can bridge the storage ceiling and leave supplies for negative production', () => {
  const { transport, scenario, source, stock } = transportFixture();
  source.resources.metal = stock(4000000);
  source.resources.deuterium = stock(40000);
  const overflowing = transport.compare({
    ...scenario, balances: { ...scenario.balances, metal: stock(0, 100, 1000000) },
    localStart: Infinity
  });
  assert.equal(overflowing.option.load.metal, 1839300);
  assert.equal(overflowing.option.start, 2400);

  const depleting = transport.compare({
    ...scenario, balances: { ...scenario.balances, deuterium: stock(50, -1) },
    costs: { metal: 0, crystal: 0, deuterium: 100 }, localStart: Infinity
  });
  assert.equal(depleting.option.load.deuterium, 893);
  assert.equal(depleting.option.start, 2400);
});

test('the comparison skips ineffective flights and handles a transport to the source planet’s moon', () => {
  const { transport, scenario, settings, source } = transportFixture();
  assert.equal(transport.compare({ ...scenario, localStart: 1200 }).status, 'WAIT');
  const moon = transport.compare({ ...scenario, target: { coords: source.coords, isMoon: true } });
  assert.equal(moon.option.outbound, 118);
  settings.combustionDrive = undefined;
  assert.equal(transport.compare(scenario).status, 'DRIVE');
  settings.combustionDrive = 5;
  assert.equal(transport.compare(scenario).status, 'UNLOCK');
});
