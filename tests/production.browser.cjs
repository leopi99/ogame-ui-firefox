const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..', 'Ogame UI++');
const url = 'https://s282-it.ogame.gameforge.com/game/index.php';
const files = file => fs.readFileSync(path.join(root, file), 'utf8');

function productionStorage () {
  const values = {};
  const pages = new Set();
  let onMessage;

  function publish (changes) {
    for (const page of pages) {
      void page.evaluate(changes => window.onStorage?.(changes, 'local'), changes).catch(() => {});
    }
  }

  const storage = {
    async get (keys) {
      const requested = keys || Object.keys(values);
      return Object.fromEntries(requested.filter(key => key in values).map(key => [key, values[key]]));
    },
    async set (writes) {
      const changes = {};
      for (const [key, value] of Object.entries(writes)) {
        changes[key] = { oldValue: values[key], newValue: value };
        values[key] = value;
      }
      publish(changes);
    },
    async remove (keys) {
      const changes = {};
      for (const key of keys) {
        changes[key] = { oldValue: values[key] };
        delete values[key];
      }
      publish(changes);
    }
  };
  vm.runInNewContext(files('src/production/storage.js'), {
    URL, Date, browser: { storage: { local: storage }, runtime: { onMessage: {
      addListener (listener) { onMessage = listener; }
    } } }
  });
  function handle (message, sender) {
    let respond;
    const response = new Promise(resolve => { respond = resolve; });
    if (onMessage(message, sender, respond) === true) return response;
  }

  return { values, broadcasts: pages, handle };
}

async function waitFor (condition, description) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (condition()) return;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  assert.fail('Timed out: ' + description);
}

test('queue observations, popup updates and a scoped reset work across tabs', { timeout: 30000 }, async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const { values, broadcasts, handle } = productionStorage();
  const key = 'production:s282-it.ogame.gameforge.com:1:building:2';
  const other = 'production:s282-it.ogame.gameforge.com:10:building:2';
  const errors = [];
  const network = [];
  async function setup(body, active = true) {
    const page = await browser.newPage();
    broadcasts.add(page);
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      if (route.request().url() === url) return route.fulfill({ contentType: 'text/html', body });
      network.push(route.request().url());
      return route.abort();
    });
    await page.exposeFunction('sendToBackground', message => {
      return handle(message, {url});
    });
    await page.exposeFunction('readStorage', () => values);
    await page.goto(url);
    await page.evaluate(active => {
      let focused = active;
      const handlers = new Set();
      window.onStorage = (changes, area) => handlers.forEach(fn => fn(changes, area));
      window.changeFocus = active => { focused = active; window.dispatchEvent(new Event(active ? 'focus' : 'blur')); };
      document.hasFocus = () => focused;
      Object.defineProperty(document, 'visibilityState', { get: () => 'visible' });
      window.browser = {
        runtime: {sendMessage: window.sendToBackground}, i18n: {getUILanguage: () => 'it'},
        storage: {local:{get:window.readStorage}, onChanged:{
          addListener(fn){handlers.add(fn);}, removeListener(fn){handlers.delete(fn);}
        }}
      };
    }, active);
    return page;
  }
  const add = async (page, ...names) => {
    for (const file of names) await page.addScriptTag({ content: files(file) });
  };
  const metas = '<!doctype html><head><meta name="ogame-player-id" content="1"><meta name="ogame-planet-id" content="2"><meta name="ogame-language" content="en"></head>';
  const idle = '<div id="productionboxbuildingcomponent"><div class="content">Idle</div></div>';
  const end = Date.now() + 3600000;
  const active = '<div id="productionboxbuildingcomponent"><div class="content"><time data-end="' + end + '">1h</time></div></div>';
  const originalTab = await setup(metas + '<body>' + idle +
    '<ul id="menuTable"></ul><div id="contentWrapper"><div id="pageContent"><div id="middle"></div></div></div></body>');
  const activeTab = await setup(metas + '<body>' + active + '</body>', false);
  await add(originalTab, 'src/production/summary.js', 'src/production/page.js');
  await add(activeTab, 'src/production/summary.js', 'src/production/page.js');
  await waitFor(() => values[key]?.endAt === null, 'initial idle');
  await originalTab.evaluate(() => window.changeFocus(false));
  await activeTab.evaluate(() => window.changeFocus(true));
  await waitFor(() => values[key]?.endAt === end, 'active in second tab');
  const seenAt = values[key].seenAt;
  await activeTab.evaluate(() => window.changeFocus(false));
  await originalTab.evaluate(() => window.changeFocus(true));
  await originalTab.waitForFunction(end => JSON.parse(document.documentElement.dataset.uippQueueTimings || '{}')['building:2']?.endAt === end, end);
  assert.equal(values[key].seenAt, seenAt);
  assert.equal(values[key].endAt, end);
  await handle({type:'uipp-production-save', playerId:'1', seenAt:seenAt - 1, records:{'building:2':{endAt:null}}}, {url});
  assert.equal(values[key].endAt, end);
  await handle({type:'uipp-production-save', playerId:'10', seenAt:Date.now(), universe:'Other',
    records:{'building:2':{type:'building', name:'Tecnologia', endAt:end}}}, {url});
  assert.equal(values[other].endAt, end);
  assert.equal(handle({type:'uipp-production-reset', playerId:'10'}, {url:'https://example.net/game/index.php'}), undefined);

  const popup = await setup(metas + '<body><div id="universe-picker"><label></label><select id="universe"></select></div><p id="snapshot"></p><section id="production"></section></body>');
  await add(popup, 'src/production/summary.js', 'popup/production.js');
  await popup.waitForFunction(() => document.getElementById('universe').options.length === 2);
  await originalTab.addScriptTag({ path: require.resolve('jquery') });
  await originalTab.evaluate(() => {
    window.config = { tradeRate: [3,2,1], features: {}, language: 'en', history: {} };
    window.uipp_images = {features: {}};
    window._saveConfig = () => {};
    window._resetConfig = () => { window.didResetLocal = true; };
    window._initializeUippConfig = () => {};
  });
  await add(originalTab, 'src/utils/i18n.js', 'src/utils/on-menu-click.js', 'src/utils/history-utils.js',
    'src/tab-stats.js', 'src/tab-neighbors.js', 'src/tab-idle-players.js', 'src/tab-settings.js');
  await originalTab.evaluate(() => {
    window._addTabStats();
    window._addTabNeighbors();
    window._addTabIdlePlayers();
    window._addTabSettings();
  });
  await originalTab.locator('#menuTable .settings a').click();
  await originalTab.locator('#uipp-language').selectOption('it');
  assert.equal(await originalTab.locator('[data-uipp-menu-label=MENU_STATS]').innerText(), 'Statistiche');
  assert.equal(await originalTab.locator('#uipp-language').inputValue(), 'it');
  assert.match(await originalTab.locator('.uiEnhancementWindow').innerText(), /Ripristina tutti i dati e le impostazioni/);
  assert.match(await originalTab.evaluate(() => window._getPlayerScoreTrend('999', 'g').html), /Storico dei punteggi insufficiente/);
  await originalTab.locator('#reset-all').check();
  await originalTab.locator('[data-uipp-production-reset]').click();
  await waitFor(() => !(key in values) && values['production-reset:s282-it.ogame.gameforge.com:1'], 'account reset');
  assert.equal(await originalTab.evaluate(() => window.didResetLocal), true);
  assert.equal(values[other].endAt, end);
  await originalTab.getByText('Rilevazioni di produzione cancellate per questo account.').waitFor();
  await popup.waitForFunction(() => document.getElementById('universe').options.length === 1);
  await popup.getByText('Tecnologia', { exact: true }).waitFor();
  await handle({type:'uipp-production-save', playerId:'1', seenAt:seenAt + 1, records:{'building:2':{endAt:end}}}, {url});
  assert.equal(values[key], undefined);
  await originalTab.evaluate(() => window.changeFocus(false));
  await activeTab.evaluate(() => window.changeFocus(true));
  await activeTab.waitForFunction(() => document.documentElement.dataset.uippQueueTimings === '{}');
  assert.equal(values[key], undefined, 'Returning to an old tab must not resurrect reset data.');

  const legacyTab = await setup(metas + '<body><div id="productionboxbuildingcomponent"><div class="content"><div id="buildingCountdown"></div></div></div></body>');
  await add(legacyTab, 'src/production/summary.js', 'src/production/page.js', 'src/utils/upgrade-planner.js');
  await legacyTab.waitForFunction(() => document.documentElement.hasAttribute('data-uipp-queue-timings'));
  await legacyTab.locator('#buildingCountdown').evaluate(el => {el.textContent = '00:23:15';});
  await waitFor(() => Number.isFinite(values[key]?.endAt), 'legacy timer first Text node');
  const legacyAt = values[key].endAt;
  await legacyTab.locator('#buildingCountdown').evaluate(el => {el.firstChild.data = '00:33:15';});
  await waitFor(() => values[key]?.endAt > legacyAt + 500000, 'legacy timer CharacterData update');
  const legacyTimestamp = values[key].seenAt;
  await legacyTab.evaluate(() => { window.changeFocus(false); window.changeFocus(true); });
  await legacyTab.waitForFunction(() => document.documentElement.hasAttribute('data-uipp-queue-timings'));
  await legacyTab.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  assert.equal(values[key].seenAt, legacyTimestamp, 'Refocusing must preserve unchanged text timer.');

  const output = await legacyTab.evaluate(() => {
    const planner = window.uipp_upgradePlanner;
    const resources = { lastUpdate: 0, metal: { now:0, max:500, prod:1 } };
    window.resourcesBar = { resources: { metal: { amount:0, storage:500, production:1 } } };
    const trackers = Object.fromEntries(planner.resources.map(name => [name, planner.trackAmount()]));
    const costs = {metal:100, crystal:0, deuterium:0};
    const first = planner.availability(planner.snapshot(resources, 0, true, trackers), costs).seconds;
    window.resourcesBar.resources.metal.production = 0;
    const after = planner.availability(planner.snapshot(resources, 100000, true, trackers), costs);
    const old = planner.queueSlot({'building:2':{endAt:null, seenAt:1}}, 1, '2', 901000).status;
    const fresh = planner.queueSlot({'building:2':{endAt:null, seenAt:900000}}, 1, '2', 901000).status;
    return [first, after.blockers[0].reason, old, fresh];
  });
  assert.deepEqual(output, [100, 'PRODUCTION', 'unknown', 'idle']);
  const shipEnd = Date.now() + 3900000;
  const queueEnd = shipEnd + 120000;
  const ships = await setup(metas + '<body><div id="productionboxshipyardcomponent"><div class="content">' +
    '<div class="productionName">Cargo leggero</div><span class="shipSumCount">1.234</span>' +
    '<time class="countdown" data-end="' + shipEnd + '"></time>' +
    '<table class="queue"><tr><td><span class="queuePic"></span><time data-end="' + queueEnd + '"></time></td></tr></table>' +
    '</div></div></body>');
  await add(ships, 'src/production/summary.js', 'src/production/page.js');
  const shipKey = 'production:s282-it.ogame.gameforge.com:1:shipyard:2';
  await waitFor(() => values[shipKey]?.endAt === shipEnd, 'current shipyard batch');
  assert.equal(values[shipKey].quantity, 1234);
  assert.equal(values[shipKey].queueEndAt, queueEnd);
  await popup.locator('#universe').selectOption({ value: 's282-it.ogame.gameforge.com:1' });
  const item = popup.locator('.uipp-production-item').filter({ hasText: 'Cargo leggero' });
  await item.getByText('Cargo leggero', { exact: true }).waitFor();
  assert.match(await item.innerText(), /Unità rimanenti 1\.?234[\s\S]*Fine lotto[\s\S]*Fine coda/);
  await ships.locator('.queue time').evaluate(timer => timer.remove());
  await waitFor(() => values[shipKey]?.queueEndAt === null, 'queue with only a known batch timer');
  await ships.waitForFunction(() => JSON.parse(document.documentElement.dataset.uippQueueTimings)['shipyard:2']?.partial);
  const overview = await setup(metas + '<body><div class="productionDetails"><span class="productionName">Laser</span>' +
    '<span class="productionLevel">25</span><time class="ship_2nd3" data-end="' + shipEnd + '"></time></div></body>');
  await add(overview, 'src/production/summary.js', 'src/production/page.js');
  const extended = 'production:s282-it.ogame.gameforge.com:1:shipyardExtended:3';
  await waitFor(() => values[extended]?.endAt === shipEnd, 'additional shipyard on another planet');
  assert.equal(values[extended].quantity, 25);
  assert.equal(values[extended].queueEndAt, null);
  assert.deepEqual(errors, []);
  assert.deepEqual(network, []);
});
