const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright');

const extension = path.join(__dirname, '..', 'Ogame UI++');

async function localPage (t, html, url) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', error => assert.fail(error.message));
  await page.route('**/*', route => {
    if (url && route.request().url() === url) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
    assert.fail('Unexpected request: ' + route.request().url());
  });
  if (url) await page.goto(url);
  else await page.setContent(html);
  await page.addScriptTag({ path: require.resolve('jquery') });
  return page;
}

async function load (page, files) {
  for (const file of files) {
    const options = { path: path.join(extension, file) };
    if (file.endsWith('.css')) await page.addStyleTag(options);
    else await page.addScriptTag(options);
  }
}

test('the shipyard and defences keep OGame’s quantity without appending an extension count', async t => {
  for (const [component, id] of [['shipyard', 202], ['defenses', 401]]) {
    await t.test(component, async t => checkQuantity(t, component, id));
  }
});

async function checkQuantity (t, component, id) {
  const page = await localPage(t, `<!doctype html>
    <div id="technologydetails_content"><div id="technologydetails" data-technology-id="${id}">
      <div class="content">
        <div class="information"><div class="build_amount">
          <label for="build_amount">Quantità</label><input id="build_amount"><span id="native-maximum">(3)</span>
        </div></div>
        <div class="costs"><span class="metal tooltip" data-value="1000"></span></div>
      </div>
    </div></div>`, 'https://s282-it.ogame.gameforge.com/game/index.php?page=ingame&component=' + component);
  await load(page, ['src/utils/upgrade-planner.js', 'src/utils/dom-events.js', 'src/costs-helper.js']);
  await page.evaluate(() => {
    window.config = { features: { missingresources: true } };
    window._getCurrentPlanetResources = () => ({
      metal: { now: 3000, max: 5000, prod: 0 },
      crystal: { now: 0, max: 5000, prod: 0 },
      deuterium: { now: 0, max: 5000, prod: 0 }
    });
    window._addCostsHelperInterval();
  });
  assert.equal(await page.locator('.costs .metal.enhanced').count(), 1);
  assert.equal(await page.locator('.build_amount label').textContent(), 'Quantità');
  assert.equal(await page.locator('#native-maximum').textContent(), '(3)');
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
    'src/upgrade-planner-view.js', 'src/utils/dom-events.js', 'src/costs-helper.js', 'style.css']);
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
    'src/utils/transport-planner.js', 'src/upgrade-planner-view.js', 'src/utils/dom-events.js', 'src/costs-helper.js', 'style.css']);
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

test('Statistics shows planet status and opens the corresponding queue, energy and resource views', async t => {
  const page = await localPage(t, `<!doctype html><meta name="ogame-player-id" content="123">
    <ul id="menuTable"></ul>
    <div id="planetList">
      <a class="planetlink" href="?cp=2"><span class="planet-koords">[1:2:3]</span></a>
      <a class="planetlink" href="?cp=3"><span class="planet-koords">[1:2:4]</span><span class="planet-name">Colonia</span></a>
    </div>
    <div id="contentWrapper"><div id="pageContent"><div id="middle"></div></div></div>`);
  await page.evaluate(() => {
    const sample = (now, level) => ({ now, level, max: 500, prod: 0 });
    window.config = {
      language: 'it',
      features: { stats: true, nextbuilds: true },
      universe: { speed: 1 },
      tradeRate: [3, 2, 1],
      inprog: {},
      players: {},
      my: { planets: {
        '[1:2:3]': {
          name: 'Terra', href: '?cp=2', coords: [1, 2, 3], moon: '[1:2:3]L',
          resources: { lastUpdate: Date.now(), energy: -18, metal: { ...sample(120, 4), max: 125 },
            crystal: sample(80, 3), deuterium: sample(40, 2) }
        },
        '[1:2:3]L': {
          coords: [1, 2, 3], isMoon: true,
          resources: { metal: sample(20, 0), crystal: sample(0, 0), deuterium: sample(0, 0) }
        }
      } }
    };
    window.gfNumberGetHumanReadable = String;
    window._getCurrentPlanetCoordinates = () => [1, 2, 3];
    window.uipp_images = { metal: '', crystal: '', deuterium: '', resources: { metal: '', crystal: '', deuterium: '' } };
    document.documentElement.dataset.uippQueueTimings = JSON.stringify({
      'building:2': { endAt: Date.now() + 180000 },
      'shipyard:2': { endAt: Date.now() + 60000, partial: true },
      'research:global': { endAt: Date.now() + 10000 }
    });
  });
  await load(page, ['src/utils/i18n.js', 'src/utils/persistent-config.js', 'src/utils/on-menu-click.js',
    'src/utils/get-resources-worth.js', 'src/utils/formulas.js', 'src/utils/rentability-time.js',
    'src/utils/formatter-time.js', 'src/utils/formatter-number.js', 'src/utils/stats-model.js', 'src/utils/upgrade-planner.js',
    'src/upgrade-planner-view.js', 'src/tab-stats.js', 'style.css']);
  await page.evaluate(() => window._addTabStats());
  await page.locator('#menuTable .stats a').click();
  assert.deepEqual(await page.locator('.uipp-current-global-resources').allTextContents(), ['140', '80', '40']);
  const overview = page.locator('.uipp-planet-overview');
  const terra = overview.getByRole('row', { name: /Terra/ });
  assert.match(await terra.innerText(), /Lotto in corso[\s\S]*Energia insufficiente · -18[\s\S]*Deposito quasi pieno · Metallo · 96%/);
  assert.doesNotMatch(await overview.getByRole('row', { name: /Colonia/ }).innerText(), /Coda in corso/);
  await terra.getByRole('button', { name: /Lotto in corso/ }).click();
  assert.equal(await page.locator('[data-uipp-production]').evaluate(panel => panel === document.activeElement), true);
  await terra.getByRole('button', { name: /Energia insufficiente/ }).click();
  assert.equal(await page.getByRole('button', { name: 'Energia', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.equal(await page.getByRole('combobox', { name: 'Pianeta', exact: true }).inputValue(), '0');
  await page.getByRole('tab', { name: 'Panoramica' }).click();
  await terra.getByRole('button', { name: /Deposito quasi pieno/ }).click();
  assert.equal(await page.locator('#uipp-stats-resources-1-2-3').evaluate(row => row === document.activeElement), true);
  const metal = page.locator('.uipp-planet-stats button[data-resource=metal]');
  assert.equal(await metal.getAttribute('data-current'), '140');
  await metal.click();
  assert.deepEqual(await page.locator('.uipp-stats-selection dd').allTextContents(), ['140', '0', '0']);
});

test('native Resource Settings feed production statistics and estimates only while the data agree', async t => {
  const amounts = (metal, crystal, deuterium, energy) => Object.entries({ metal, crystal, deuterium, energy })
    .map(([resource, text]) => `<td data-resourceidx="${resource}" class="${resource === 'energy' && text === '376' ?
      'overmark' : ''}"><span>${text}</span></td>`).join('');
  const page = await localPage(t, `<!doctype html><html lang="it"><meta name="ogame-player-id" content="123">
    <ul id="menuTable"></ul>
    <div id="planetList"><a class="planetlink active"><span class="planet-koords">[1:2:3]</span></a></div>
    <div id="contentWrapper"><div id="pageContent"><div id="middle">
      <table class="list listOfResourceSettingsPerPlanet">
        <tr><td id="factor" colspan="7">Fattore di produzione: 72,5%</td></tr>
        <tr class="1"><td class="label">Miniera di Metallo (Livello 12)</td><td></td>
          ${amounts('7.200', '0', '0', '376')}<td><select><option value="100">100%</option></select></td></tr>
        <tr class="1004"><td class="label">Collezionista</td><td></td>
          ${amounts('1.800', '90', '0', '100')}<td></td></tr>
        <tr class="4"><td class="label">Centrale solare (Livello 12)</td><td></td>
          ${amounts('0', '0', '0', '300')}<td><select><option value="100" selected>100%</option></select></td></tr>
        <tr class="212"><td class="label">Satellite Solare (Numero: 7)</td><td></td>
          ${amounts('0', '0', '0', '175')}<td></td></tr>
        <tr class="summary summaryHourly"><td class="label" colspan="2">Totale per ora</td>
          <td data-resourceidx="metal"><span data-tooltip-title="2.009.600,125">2M</span></td>
          <td data-resourceidx="crystal"><span data-tooltip-title="4.000,75">4.000</span></td>
          <td data-resourceidx="deuterium"><span>−50</span></td>
          <td data-resourceidx="energy"><span>−180/475</span></td><td></td></tr>
      </table>
    </div></div></div>`, 'https://s282-it.ogame.gameforge.com/game/index.php?page=ingame&component=resourcesettings');
  await load(page, ['src/utils/i18n.js', 'src/utils/persistent-config.js', 'src/utils/on-menu-click.js',
    'src/utils/get-resources-worth.js', 'src/utils/get-current-planet-coordinates.js',
    'src/utils/resource-settings.js', 'src/utils/get-current-planet-resources.js',
    'src/utils/formulas.js', 'src/utils/upgrade-planner.js', 'src/utils/rentability-time.js',
    'src/utils/formatter-time.js', 'src/utils/stats-model.js', 'src/utils/energy-planner.js',
    'src/upgrade-planner-view.js', 'src/tab-stats.js']);
  const result = await page.evaluate(() => {
    const planet = { name: 'Terra', coords: [1, 2, 3] };
    window.config = {
      language: 'it', features: { stats: true }, universe: { speed: 1 },
      tradeRate: [3, 2, 1], inprog: {}, players: {}, my: { planets: { '[1:2:3]': planet } }
    };
    window.resourcesBar = { resources: {
      metal: { amount: 120, storage: 50000 },
      crystal: { amount: 80, storage: 50000, production: 4000.75 / 3600 },
      deuterium: { amount: 40, storage: 50000 },
      energy: { amount: -180 }
    } };
    window._num = String;
    window.uipp_images = { resources: { metal: '', crystal: '', deuterium: '' } };
    const captured = window.uipp_resourceSettings.capture();
    if (!captured) throw new Error('Resource Settings fixture was not captured');
    const rates = window._getCurrentPlanetResources();
    const getMetal = colony => window.uipp_upgradePlanner.candidates(colony).find(plan => plan.id === 1);
    const mine = getMetal(planet);
    const changed = getMetal({ ...planet, resources: { ...rates, energy: 15 } });
    const expired = window.uipp_resourceSettings.forEstimate(planet, rates, planet.productionSettings.seenAt + 86400001);
    window._addTabStats();
    document.body.append(window.uipp_upgradePlannerView.render([planet]));
    const energyOptions = window.uipp_energyPlanner.compare(planet, planet.productionSettings);
    return { captured, rates, mine, changed, expired, energyOptions,
      saved: window._getConfig().my.planets['[1:2:3]'].productionSettings };
  });
  assert.equal(result.captured, true);
  assert.equal(result.rates.metal.prod, 2009600.125 / 3600);
  assert.equal(result.rates.deuterium.prod, -50 / 3600);
  assert.equal(result.rates.metal.level, 12);
  assert.deepEqual(result.saved.energy, { balance: -180, generated: 475 });
  assert.equal(result.saved.factor, 72.5);
  assert.equal(result.mine.energyBalance, -180);
  assert.equal(result.mine.energy, 73);
  assert.ok(Math.abs(result.mine.gain - 2 * (1.1 * 13 / 12 - 1)) < 0.00001);
  assert.equal(result.changed.measuredMine, false);
  assert.equal(result.expired, null);
  const [solar, satellites] = result.energyOptions;
  assert.equal(solar.energy, 57);
  assert.equal(solar.balance, -123);
  assert.equal(satellites.count, 8);
  assert.equal(satellites.balance, 20);
  assert.deepEqual(satellites.costs, { metal: 0, crystal: 16000, deuterium: 4000 });
  assert.ok(satellites.production.metal > solar.production.metal);
  assert.equal(satellites.production.crystal, null, 'A mine rate that was not read remains unknown.');
  await page.getByRole('button', { name: 'Energia', exact: true }).click();
  await page.getByRole('row', { name: /Satelliti solari × 8/ }).waitFor();

  await page.locator('#menuTable .stats a').click();
  await page.locator('#uipp-stats-planets-tab').click();
  await page.getByText('Dettaglio produzione ed energia', { exact: true }).click();
  const details = page.locator('.uipp-production-details');
  await details.locator('summary').filter({ hasText: 'Terra [1:2:3]' }).click();
  assert.deepEqual((await details.locator('dd').allTextContents()).map(text => text.replace(/\s/g, '')),
    ['72,5%', '475', '655', '-180']);
  const mine = details.getByRole('row', { name: /Miniera di Metallo/ });
  assert.equal(await mine.getByRole('cell', { name: '-376' }).count(), 1);
});

test('defence inventory joins planet quantities to observed global lifeform bonuses', async t => {
  const page = await localPage(t, `<!doctype html><meta name="ogame-planet-id" content="2">
    <bonus-item-content-holder>
      <div data-toggable="subcategoryDefenses401">
        <bonus-item>+2,5%</bonus-item><bonus-item>–</bonus-item><bonus-item>+4%</bonus-item>
      </div>
    </bonus-item-content-holder>
    <ul><li class="technology" data-technology="401" data-status="on" aria-label="Lanciamissili"><span class="level">12</span></li>
      <li class="technology" data-technology="403" data-status="on" aria-label="Laser pesante"><span class="level">3</span></li></ul>`,
  'https://s282-it.ogame.gameforge.com/game/index.php?page=ingame&component=lfbonuses');
  await load(page, ['src/utils/i18n.js', 'src/utils/formatter-time.js', 'src/utils/get-resources-worth.js',
    'src/utils/formulas.js', 'src/utils/upgrade-planner.js', 'src/utils/defense-bonuses.js',
    'src/upgrade-planner-view.js', 'style.css']);
  const counts = await page.evaluate(() => {
    const resources = Object.fromEntries(['metal', 'crystal', 'deuterium'].map(key =>
      [key, { now: 0, max: 10000, prod: 1 }]));
    resources.energy = 500;
    const planet = { name: 'Terra', coords: [1, 2, 3], resources, planningLevels: { 1: 2 } };
    const colony = { name: 'Colonia', coords: [1, 2, 4], resources, planningLevels: { 1: 4 }, planningDefense: {
      401: { name: 'Lanciamissili', count: 40, locked: false }
    } };
    window.config = { language: 'it', tradeRate: [3, 2, 1], universe: { speed: 1 },
      my: { planets: { '[1:2:3]': planet, '[1:2:4]': colony } }, inprog: {} };
    window._saveConfig = () => {};
    window._getCurrentPlanetCoordinates = () => [1, 2, 3];
    window.uipp_captureDefenseBonuses();
    window.uipp_upgradePlanner.readLevels();
    const dashboard = document.createElement('div');
    dashboard.className = 'uipp-stats-dashboard';
    dashboard.append(window.uipp_upgradePlannerView.render([planet, colony]));
    document.body.append(dashboard);
    return window.config.lifeformDefense.units;
  });
  assert.deepEqual(counts[401], { hull: 2.5, shield: 0, attack: 4 });
  await page.getByRole('button', { name: 'Difese', exact: true }).click();
  await page.getByText('Inventario e bonus delle difese', { exact: true }).click();
  const inventory = page.getByRole('region', { name: /Inventario e bonus/ });
  assert.deepEqual((await inventory.getByRole('row', { name: /Lanciamissili/ }).locator('td').allTextContents())
    .map(text => text.replace(/\s/g, '')), ['12', '+2,5%', '0%', '+4%']);
  assert.deepEqual(await inventory.getByRole('row', { name: /Laser pesante/ }).locator('td').allTextContents(), ['3', '—', '—', '—']);
  const planet = page.getByRole('combobox', { name: 'Pianeta', exact: true });
  assert.equal(await planet.count(), 1);
  await page.setViewportSize({ width: 390, height: 900 });
  await planet.selectOption({ label: 'Colonia [1:2:4]' });
  assert.match(await inventory.getByRole('row', { name: /Lanciamissili/ }).innerText(), /40/);
  assert.equal(await inventory.evaluate(region => region.scrollWidth === region.clientWidth), true);
  await page.getByRole('button', { name: 'Energia', exact: true }).click();
  assert.equal(await planet.inputValue(), '1');
  assert.equal(await inventory.isVisible(), false);
  await page.getByRole('button', { name: 'Confronto', exact: true }).click();
  const comparison = page.getByRole('region', { name: 'Confronto', exact: true });
  assert.equal(await comparison.getByRole('row', { name: /Miniera di metallo 5/i }).count(), 1);
  assert.equal(await comparison.getByRole('row', { name: /Miniera di metallo 3/i }).count(), 0);
  await comparison.getByRole('combobox', { name: 'Pianeti da confrontare' }).selectOption('all');
  assert.equal(await comparison.getByRole('row', { name: /Miniera di metallo 3/i }).count(), 1);
  await page.getByRole('button', { name: 'Percorsi', exact: true }).click();
  assert.equal(await page.getByRole('region', { name: 'Percorsi', exact: true }).getByRole('table').count(), 1);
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
    'src/utils/history-utils.js', 'src/utils/stats-model.js', 'src/utils/score-charts.js', 'src/tab-stats.js', 'style.css']);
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
