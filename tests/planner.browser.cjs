const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright');

const extension = path.join(__dirname, '..', 'Ogame UI++');

async function localPage (t, html) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', error => assert.fail(error.message));
  await page.route('**/*', route => {
    assert.fail('Unexpected request: ' + route.request().url());
  });
  await page.setContent(html);
  await page.addScriptTag({ path: require.resolve('jquery') });
  return page;
}

async function load (page, files) {
  for (const file of files) await page.addScriptTag({ path: path.join(extension, file) });
}

test('the sidebar counts down resources, the queue and population using live production', async t => {
  const page = await localPage(t, `<!doctype html><meta name="ogame-planet-id" content="2">
    <style>#menuTable {position:fixed;left:300px;top:80px;width:150px} .content {height:140px}</style>
    <nav id="menuTable">Menu</nav>
    <div class="technology" data-status="on" data-technology="12104"></div>
    <div id="technologydetails_wrapper"><div id="technologydetails_content">
      <div id="technologydetails" data-technology-id="12104">
        <div class="content">
          <div class="information">
            <div class="build_duration"><time datetime="PT1M">1m</time></div>
            <div class="required_population"><span data-value="20000000">20 M</span></div>
          </div>
          <div class="costs"><span class="resource metal" data-value="1663"></span></div>
        </div>
      </div>
    </div></div>`);
  const start = new Date('2026-01-02T10:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 60000));
  await page.evaluate(() => {
    window.config = { language: 'it', my: { planets: {} }, tradeRate: [3, 2, 1],
      features: { nextbuilds: false, missingresources: true, minetext: false } };
    window._getCurrentPlanetCoordinates = () => [1, 2, 3];
    window._num = String;
    window.resourcesBar = { resources: {
      metal: { amount: 0, storage: 5000, production: 1 },
      crystal: { amount: 0, storage: 5000, production: 0 },
      deuterium: { amount: 0, storage: 5000, production: 0 },
      population: { amount: 10000000, storage: 25000000, capableToFeed: 30000000, growthRate: 100000 }
    } };
    document.documentElement.dataset.uippQueueTimings = JSON.stringify({
      'lfbuilding:2': { endAt: Date.now() + 3600000, seenAt: Date.now() }
    });
  });
  await load(page, ['src/utils/i18n.js', 'src/utils/formatter-time.js', 'src/utils/get-resources-worth.js',
    'src/utils/get-current-planet-resources.js', 'src/utils/upgrade-planner.js', 'src/utils/lifeform-population.js',
    'src/upgrade-planner-view.js', 'src/utils/dom-events.js', 'src/costs-helper.js', 'style.js']);
  await page.evaluate(() => window._addCostsHelperInterval());

  const panel = page.locator('.uipp-upgrade-estimates');
  assert.match(await panel.innerText(), /Metallo · Tra 27m 43s/);
  assert.match(await panel.innerText(), /Crescita stimata · 1m 40s/);
  assert.match(await panel.innerText(), /Coda occupata[\s\S]*Tra 1h 0m 0s/);
  const dates = await panel.locator('.uipp-estimate-summary dd').allTextContents();
  await page.clock.runFor(1000);
  assert.match(await panel.innerText(), /Metallo · Tra 27m 42s/);
  assert.match(await panel.innerText(), /Crescita stimata · 1m 39s/);
  assert.match(await panel.innerText(), /Coda occupata[\s\S]*Tra 59m 59s/);
  assert.deepEqual(await panel.locator('.uipp-estimate-summary dd').allTextContents(), dates);
  await page.clock.fastForward(1662000);
  assert.match(await panel.innerText(), /Risorse\s+Disponibili/);
  assert.match(await panel.innerText(), /Requisito di popolazione raggiunto/);
  await page.evaluate(() => {
    window.resourcesBar.resources.metal.amount = 20;
    window.resourcesBar.resources.metal.production = 0;
  });
  await page.clock.runFor(1000);
  assert.match(await panel.innerText(), /Produzione di Metallo a zero o negativa/);
  await page.locator('#technologydetails_wrapper').evaluate(node => node.remove());
  await panel.waitFor({ state: 'detached' });
});

test('nearby idle filters accept confirmed zero scores and exclude missing scores or flight times', async t => {
  const page = await localPage(t, `<!doctype html><ul id="menuTable"></ul>
    <div id="contentWrapper"><div id="pageContent"><div id="middle"></div></div></div>`);
  await page.evaluate(() => {
    window.config = { language: 'it', idleFilters: { 'flight-time': [null, 1800], 'military-score': [0, 0] } };
    window._getCurrentPlanetCoordinates = () => [1, 1, 1];
    window._escapeUippHtml = value => String(value ?? '');
    window.uipp_scoreHumanReadable = String;
    window.$.tablesorter = { addParser () {} };
    window.$.fn.tablesorter = function () { return this; };
    window._loadNearbyIdles = async () => ({
      universe: { speedFleet: 10, donutSystem: 0 },
      seenAt: Date.now(),
      rows: [
        { id: '1', name: 'Vicino', coords: [1, 1, 2], militaryScore: 0 },
        { id: '2', name: 'Punteggio sconosciuto', coords: [1, 1, 3] },
        { id: '3', name: 'Durata sconosciuta', coords: [2, 1, 1], militaryScore: 0 },
        { id: '4', name: 'Lontano', coords: [1, 99, 2], militaryScore: 0 }
      ]
    });
  });
  await load(page, ['src/utils/i18n.js', 'src/utils/formatter-time.js', 'src/utils/formulas.js',
    'src/utils/on-menu-click.js', 'src/tab-idle-players.js']);
  await page.evaluate(() => window._addTabIdlePlayers());
  await page.locator('#menuTable .idles a').click();
  const rows = page.locator('.uipp-idles-table tbody tr');
  await rows.last().waitFor({ state: 'attached' });
  assert.deepEqual(await rows.evaluateAll(items => items.map(row => row.hidden)), [false, true, true, true]);
});

test('the Statistics menu renders empire totals and selectable planet figures', async t => {
  const page = await localPage(t, `<!doctype html><meta name="ogame-player-id" content="123">
    <ul id="menuTable"></ul>
    <div id="planetList"><span class="planet-koords">[1:2:3]</span></div>
    <div id="contentWrapper"><div id="pageContent"><div id="middle"></div></div></div>`);
  await page.evaluate(() => {
    const sample = (now, level) => ({ now, level, max: 500, prod: 0 });
    window.config = {
      language: 'it',
      features: { stats: true },
      universe: { speed: 1 },
      tradeRate: [3, 2, 1],
      inprog: {},
      players: {},
      my: { planets: {
        '[1:2:3]': {
          name: 'Terra', coords: [1, 2, 3], moon: '[1:2:3]L',
          resources: { lastUpdate: Date.now(), metal: sample(120, 4), crystal: sample(80, 3), deuterium: sample(40, 2) }
        },
        '[1:2:3]L': {
          coords: [1, 2, 3], isMoon: true,
          resources: { metal: sample(20, 0), crystal: sample(0, 0), deuterium: sample(0, 0) }
        }
      } }
    };
    window._num = String;
    window.uipp_images = { resources: { metal: '', crystal: '', deuterium: '' } };
  });
  await load(page, ['src/utils/i18n.js', 'src/utils/persistent-config.js', 'src/utils/on-menu-click.js',
    'src/utils/get-resources-worth.js', 'src/utils/formulas.js', 'src/utils/rentability-time.js',
    'src/utils/formatter-time.js', 'src/utils/stats-model.js', 'src/tab-stats.js']);
  await page.evaluate(() => window._addTabStats());
  await page.locator('#menuTable .stats a').click();
  assert.deepEqual(await page.locator('.uipp-current-global-resources').allTextContents(), ['140', '80', '40']);
  await page.locator('#uipp-stats-planets-tab').click();
  const metal = page.locator('.uipp-planet-stats button[data-resource=metal]');
  assert.equal(await metal.getAttribute('data-current'), '140');
  await metal.click();
  assert.deepEqual(await page.locator('.uipp-stats-selection dd').allTextContents(), ['140', '0', '0']);
});
