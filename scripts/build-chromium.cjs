const { cp, readFile, rm, writeFile } = require('node:fs/promises');
const path = require('node:path');

const source = path.join(__dirname, '..', 'Ogame UI++');
const output = path.join(__dirname, '..', 'dist', 'chromium');

async function buildChromium (destination = output) {
  const firefox = JSON.parse(await readFile(path.join(source, 'manifest.json'), 'utf8'));
  const {
    manifest_version: firefoxVersion, browser_specific_settings: gecko,
    browser_action: action, background, web_accessible_resources: resources,
    ...common
  } = firefox;
  if (firefoxVersion !== 2 || !gecko?.gecko || background.scripts.length !== 1) {
    throw new Error('Review the Chromium manifest conversion after changing the Firefox manifest.');
  }
  const manifest = {
    ...common,
    manifest_version: 3,
    // Both builds use Element.setHTML() to read OGame's tooltips.
    minimum_chrome_version: '146',
    action,
    background: { service_worker: background.scripts[0] },
    web_accessible_resources: [{
      resources,
      // Chromium accepts only an origin pattern with a wildcard path here.
      matches: [...new Set(common.content_scripts.flatMap(entry =>
        entry.matches.map(match => match.replace(/^(https:\/\/[^/]+)\/.*$/, '$1/*'))
      ))]
    }]
  };
  await rm(destination, { recursive: true, force: true });
  await cp(source, destination, {
    recursive: true,
    filter: file => !path.basename(file).startsWith('.')
  });
  await writeFile(path.join(destination, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
}

if (require.main === module) {
  buildChromium().then(() => {
    console.log('Chromium extension built in ' + path.relative(process.cwd(), output));
  }).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { buildChromium };
