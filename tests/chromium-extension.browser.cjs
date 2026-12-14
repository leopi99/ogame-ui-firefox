const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright');
const { buildChromium } = require('../scripts/build-chromium.cjs');

test('the Chromium package loads its OGame interface and displays the saved queue in the popup', { timeout: 30000 }, async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'colony-ledger-test-'));
  const extension = path.join(directory, 'extension');
  let context;
  try {
    await buildChromium(extension);
    context = await chromium.launchPersistentContext(path.join(directory, 'profile'), {
      channel: 'chromium',
      args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension]
    });
    const url = 'https://s282-it.ogame.gameforge.com/game/index.php?page=ingame&component=overview';
    const jquery = new URL('/jquery.js', url).href;
    const errors = [];
    const unexpected = [];
    await context.route(/^https?:\/\//, route => {
      switch (route.request().url()) {
        case url:
          return route.fulfill({
            contentType: 'text/html',
            headers: { 'Content-Security-Policy': "script-src 'self'; img-src chrome-extension:" },
            body: `<!doctype html><html lang="it"><head>
              <meta name="ogame-player-id" content="1">
              <meta name="ogame-planet-id" content="2">
              <meta name="ogame-planet-name" content="Colonia">
              <meta name="ogame-language" content="it">
              <script src="/jquery.js"></script>
              </head><body>
                <ul id="menuTable"></ul>
                <div id="contentWrapper"><div id="pageContent"><div id="middle">
                  <div id="productionboxbuildingcomponent">
                    <div class="productionName">Miniera di metallo</div>
                    <time data-end="${Date.now() + 3600000}">1h</time>
                  </div>
                </div></div></div>
              </body></html>`
          });
        case jquery:
          return route.fulfill({ path: require.resolve('jquery') });
        default:
          unexpected.push(route.request().url());
          return route.abort();
      }
    });
    const game = context.pages()[0];
    game.on('pageerror', error => errors.push(error.message));
    await game.goto(url);
    await game.locator('#menuTable [data-uipp-menu-label]').first().waitFor();
    const hourlyRate = await game.evaluate(() => {
      const tooltip = '<table><tr><td></td></tr><tr><td></td></tr><tr><td><span>3.600</span></td></tr></table>';
      window.resourcesBar = { resources: {
        metal: { amount: 0, storage: 5000, tooltip },
        crystal: { amount: 0, storage: 5000, production: 0 },
        deuterium: { amount: 0, storage: 5000, production: 0 }
      } };
      return window._getCurrentPlanetResources().metal.prod * 3600;
    });
    assert.equal(hourlyRate, 3600);
    await game.waitForFunction(() => {
      const queues = JSON.parse(document.documentElement.dataset.uippQueueTimings || '{}');
      return queues['building:2']?.endAt > Date.now();
    });
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    assert.equal(await game.evaluate(async () => {
      const icon = new Image();
      icon.src = window.uipp_images.resources.metal;
      await icon.decode();
      return icon.naturalWidth > 0;
    }), true);
    const popup = await context.newPage();
    popup.on('pageerror', error => errors.push(error.message));
    await popup.goto(new URL('/popup/production.html', worker.url()).href);
    await popup.getByText('Miniera di metallo').waitFor();
    await popup.getByText('Colonia').waitFor();
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpected, []);
  } finally {
    await context?.close();
    await rm(directory, { recursive: true, force: true });
  }
});
