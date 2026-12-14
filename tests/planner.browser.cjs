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
            <ul>
              <li class="build_duration"><time datetime="PT1M">1m</time></li>
              <li class="required_population"><span data-value="20000000">20 M</span></li>
            </ul>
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
      features: { nextbuilds: false, missingresources: true, minetext: true } };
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
  await load(page, ['src/utils/i18n.js', 'src/utils/formatter-time.js',
    'src/utils/get-current-planet-resources.js', 'src/utils/upgrade-planner.js', 'src/utils/lifeform-population.js',
    'src/upgrade-planner-view.js', 'src/utils/dom-events.js', 'src/costs-helper.js', 'style.js']);
  await page.evaluate(() => window._addCostsHelperInterval());

  const panel = page.locator('.uipp-upgrade-estimates');
  assert.match(await panel.innerText(), /Metallo · Tra 27m 43s/);
  assert.deepEqual(await page.locator('#technologydetails .information li').allTextContents(), ['1m', '20 M']);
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

test('the sidebar compares production with a colony transport and respects the saved reserve', async t => {
  const page = await localPage(t, `<!doctype html>
    <meta name="ogame-planet-id" content="2"><meta name="ogame-planet-type" content="planet">
    <style>#menuTable {position:fixed;left:300px;top:80px;width:150px} .content {height:140px}</style>
    <nav id="menuTable">Menu</nav>
    <div id="planetList">
      <a class="planetlink active"><span class="planet-koords">[1:2:3]</span></a>
      <a class="planetlink"><span class="planet-koords">[1:2:4]</span></a>
    </div>
    <div class="technology" data-status="on" data-technology="1"></div>
    <div id="technologydetails_wrapper"><div id="technologydetails_content">
      <div id="technologydetails" data-technology-id="1"><div class="content">
        <div class="costs"><span class="resource metal" data-value="2000000"></span></div>
      </div></div>
    </div></div>`);
  const start = new Date('2026-01-02T10:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 60000));
  await page.evaluate(() => {
    const stock = (now, prod = 0) => ({ now, prod, max: 5000000 });
    const colony = (name, position, amount) => ({ name, coords: [1, 2, position], resources: {
      lastUpdate: Date.now(), metal: stock(amount), crystal: stock(0), deuterium: stock(10000)
    } });
    window.config = {
      language: 'it',
      universe: { speedFleet: 2 },
      combustionDrive: 6,
      my: { planets: {
        '[1:2:4]': colony('Colonia', 4, 2200000),
        '[1:2:5]': colony('Ex colonia', 5, 4000000)
      } },
      tradeRate: [3, 2, 1],
      features: { nextbuilds: false, missingresources: true, minetext: false },
      transportReserve: { metal: 400000, crystal: 0, deuterium: 1500 }
    };
    window._num = String;
    window._saveConfig = () => { window.reserveSaved = { ...window.config.transportReserve }; };
    window.resourcesBar = { resources: {
      metal: { amount: 0, storage: 5000000, production: 100 },
      crystal: { amount: 0, storage: 5000000, production: 0 },
      deuterium: { amount: 0, storage: 5000000, production: 0 }
    } };
    document.documentElement.dataset.uippQueueTimings = JSON.stringify({
      'building:2': { endAt: Date.now() + 2400000, seenAt: Date.now() }
    });
  });
  await load(page, ['src/utils/i18n.js', 'src/utils/formatter-time.js', 'src/utils/get-current-planet-coordinates.js',
    'src/utils/get-current-planet-resources.js', 'src/utils/formulas.js', 'src/utils/upgrade-planner.js',
    'src/utils/transport-planner.js', 'src/upgrade-planner-view.js', 'src/utils/dom-events.js', 'src/costs-helper.js', 'style.js']);
  await page.evaluate(() => window._addCostsHelperInterval());

  const comparison = page.locator('.uipp-estimate-transport');
  await comparison.getByText('Aspettare o trasportare', { exact: true }).click();
  assert.equal(await comparison.evaluate(node => node.open), true);
  await comparison.dispatchEvent('toggle');
  assert.match(await comparison.innerText(), /Solo produzione locale\s+Tra 5h 33m 20s/);
  assert.match(await comparison.innerText(), /Trasporto da\s+Colonia \[1:2:4\]/);
  assert.match(await comparison.innerText(), /Avvio con il trasporto\s+Tra 40m 0s/);
  assert.match(await comparison.innerText(), /Andata e ritorno\s+53m 34s/);
  assert.match(await comparison.innerText(), /1\.760\.000 Metallo/);
  assert.match(await comparison.innerText(), /71 cargo grandi/);
  const reserve = comparison.getByRole('spinbutton', { name: 'Deuterio' });
  await reserve.fill('10000');
  await reserve.press('Tab');
  assert.match(await comparison.innerText(), /Nessun trasporto utile stimato con queste scorte e riserve/);
  assert.equal(await page.evaluate(() => window.reserveSaved.deuterium), 10000);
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

test('Statistics history labels both charts and shares the same legend colors on narrow screens', async t => {
  const page = await localPage(t, `<!doctype html><meta name="ogame-player-id" content="123">
    <ul id="menuTable"></ul>
    <div id="contentWrapper"><div id="pageContent"><div id="middle"></div></div></div>`);
  await page.evaluate(() => {
    window.config = {
      language: 'it',
      features: { charts: true },
      tradeRate: [3, 2, 1],
      inprog: {},
      my: { planets: {} },
      players: { 123: { economyScore: 600, researchScore: 300, militaryScore: 150 } },
      history: { 123: {
        '2026-01-01': { t: Date.UTC(2026, 0, 1), e: 500, r: 250, m: 125, g: 875 },
        '2026-01-02': { t: Date.UTC(2026, 0, 2), e: 600, r: 300, m: 150, g: 1050 }
      } }
    };
    window.uipp_scoreHumanReadable = String;
  });
  await load(page, ['src/utils/i18n.js', 'src/utils/on-menu-click.js', 'src/utils/get-resources-worth.js',
    'src/utils/history-utils.js', 'src/utils/stats-model.js', 'src/utils/score-charts.js', 'src/tab-stats.js', 'style.js']);
  await page.evaluate(() => window._addTabStats());
  await page.locator('#menuTable .stats a').click();
  await page.getByRole('tab', { name: 'Storico' }).click();

  const section = page.getByRole('tabpanel', { name: 'Storico' });
  const legend = section.getByRole('list', { name: 'Legenda dei punteggi' });
  assert.deepEqual(await legend.getByRole('listitem').allTextContents(), ['Punti economia', 'Punti ricerca', 'Punti militari']);
  const timeline = section.getByRole('img', { name: 'Andamento dei punteggi' });
  const split = section.getByRole('img', { name: 'Ripartizione all’ultima rilevazione' });
  assert.deepEqual(await section.locator('figcaption').allTextContents(), ['Andamento dei punteggi', 'Ripartizione all’ultima rilevazione']);
  const legendColors = await legend.locator('.uipp-score-swatch').evaluateAll(nodes => nodes.map(node => node.style.backgroundColor));
  assert.deepEqual(await timeline.locator('polygon').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).fill)), legendColors);
  assert.deepEqual(await split.locator('circle').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).stroke)), legendColors);
  const [economy, research, military] = await timeline.locator('polygon').evaluateAll(nodes =>
    nodes.map(node => node.getAttribute('points').split(' ')));
  assert.deepEqual(economy.slice(2).reverse(), research.slice(0, 2));
  assert.deepEqual(research.slice(2).reverse(), military.slice(0, 2));

  await page.setViewportSize({ width: 425, height: 900 });
  const boxes = await section.locator('figure').evaluateAll(figures =>
    figures.map(figure => ({ top: figure.getBoundingClientRect().top, bottom: figure.getBoundingClientRect().bottom })));
  assert.ok(boxes[1].top > boxes[0].bottom);
  assert.ok(await legend.isVisible());
});
