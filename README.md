# [OGame UI++](https://addons.mozilla.org/en-US/firefox/addon/ogame-ui-extension/)
This is a fork of [Chrome Ogame UI++](https://github.com/eswak/chrome-ogame-ui-extension)

The firefox extension: [Firefox OGame UI++](https://addons.mozilla.org/en-US/firefox/addon/ogame-ui-extension/)

A Firefox extension that enhances the OGame interface by adding elements and menu entries.

## Compatibility Ogame Version:
  - 6.*
  - 7.*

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

OGame UI++ reads the open game page and keeps its records in browser storage. The production PNG is generated and downloaded locally. Previously saved universe data remains available with its last saved date. Opening Nearby Idles can refresh its cache from the current universe’s public OGame API. Requests omit cookies and the referring page. The cache refreshes on demand according to the API’s update intervals. OGame itself connects to its servers during normal play.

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
