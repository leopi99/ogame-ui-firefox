# OGame Colony Ledger

Independent fork of [Chewbaka's OGame UI++ for Firefox](https://github.com/Chewbaka69/ogame-ui-firefox), originally based on [eswak's OGame UI++ for Chrome](https://github.com/eswak/chrome-ogame-ui-extension). The original Firefox version is available on [Mozilla Add-ons](https://addons.mozilla.org/en-US/firefox/addon/ogame-ui-extension/). The extension includes these attributions in [CREDITS.md](Ogame%20UI%2B%2B/CREDITS.md).

An extension for Firefox and Chromium that adds a planner, production statistics and other tools to the OGame interface.

## Chromium build

Run `npm run build:chromium` from the repository root. It copies the shared extension source to `dist/chromium/` and generates a Manifest V3 manifest from the Firefox manifest. The build requires Chromium 146 or later for the native HTML Sanitizer API.

In Chrome, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select `dist/chromium/`. Reload the OGame tab after loading the extension. When updating a local installation, rebuild to the same directory and use **Reload** in the extensions manager.

The ChatGPT desktop app uses Chromium. Local installation there depends on whether the built-in browser exposes its extensions manager and **Load unpacked** for your workspace. See [OpenAI's browser extension availability documentation](https://help.openai.com/en/articles/20001535-managing-chatgpt-desktop-browser-policies-with-mdm).

## Firefox signing

The package requires Firefox 148 or later for the native HTML Sanitizer API. It has a dedicated add-on ID so it can be signed independently of the original. Firefox treats this as a separate add-on. The production popup repopulates its extension-local data when you revisit OGame.

From the repository root, validate and build the package:

```sh
npm ci
npx playwright install chromium
npm run check
npm run build
```

Use Node.js 24. Run `npm run check` before packaging to execute ESLint, Mozilla's validator, the unit tests and the browser regression suite. The browser tests simulate game pages and extension storage locally. `npm run build` writes the unsigned ZIP to `dist/`.

In the [AMO Developer Hub](https://addons.mozilla.org/developers/addon/submit/), choose **On your own** (unlisted) and upload the ZIP from `dist/`. This ZIP contains `manifest.json` at its root. The extension ships its readable source directly and requires no separate source upload. For functional testing that requires login, provide a dedicated OGame test account in the private reviewer notes. Once Mozilla signs the submission, download the signed XPI and install it using **Add-ons and Themes → Install Add-on From File** in Firefox.

### Notes for reviewers

Source repository for this fork: [leopi99/ogame-ui-firefox](https://github.com/leopi99/ogame-ui-firefox).

The extension runs on HTTPS OGame pages. The statistics, planner and PNG export run locally. Nearby Idles refreshes public XML snapshots on demand from the same OGame server using GET with credentials and the referrer omitted. The request paths contain fixed public API parameters. The extension sends no account data, notes, telemetry or images.

The code runs as shipped, with no minified dependencies. Charts are built with local SVG elements. The extension reads the production rate from OGame's resource bar. When that rate is missing, it reads OGame's tooltip using the browser's native HTML Sanitizer API and a detached template.

The original Firefox extension's code was released under [MPL 2.0](https://addons.mozilla.org/en-US/firefox/addon/ogame-ui-extension/versions/). The license text is included in `Ogame UI++/LICENSE`.

## Languages
Available in-game languages :
 - :gb: English
 - :fr: French
 - :es: Spanish
 - :tr: Turkish
 - :de: German
 - :poland: Polish
 - :it: Italian

## Features
This extension improves the user interface by adding several features :
  - Remaining storage time under current planet's resources
  - Statistices tab : look at all your planet's resources ticking in real time
  - Next recommended builds : know the ROI on your mines & build wisely
  - Pre-fill the solar satelite text field if you have negative energy
  - Review previously saved scores and nearby players, where available
  - Fast deploy/transport icons when you hover your planets
  - Download production statistics as a PNG

## Local data

OGame Colony Ledger reads the open game page and keeps its records in browser storage. The production PNG is generated and downloaded locally. Previously saved universe data remains available with its last saved date. Opening Nearby Idles can refresh its cache from the current universe’s public OGame API. Requests omit cookies and the referring page. The cache refreshes on demand according to the API’s update intervals. OGame itself connects to its servers during normal play.

## Errors
### QUOTA_EXCEEDED_ERR
  - Opera: opera:config -> Domain Quota For localStorage -> 15816
  - Firefox: about:config -> dom.storage.default_quota -> 15816

## Screenshots

![Screenshot 1](uipp.1.png)

![Screenshot 2](uipp.2.png)

![Screenshot 3](uipp.3.png)

![Screenshot 4](uipp.4.png)

![Screenshot 5](uipp.5.png)

![Screenshot 6](uipp.6.png)

![Screenshot 7](uipp.7.png)
