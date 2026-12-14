// add image url object
var uipp_images = {
  stay: browser.runtime.getURL('img/mission-stay.jpg'),
  ship: browser.runtime.getURL('img/mission-ship.jpg'),
  metal: browser.runtime.getURL('img/mine-metal.png'),
  crystal: browser.runtime.getURL('img/mine-crystal.png'),
  deuterium: browser.runtime.getURL('img/mine-deuterium.png'),
  astrophysics: browser.runtime.getURL('img/tech-astro.png'),
  plasma: browser.runtime.getURL('img/tech-plasma.png'),
  features: {
    alliance: browser.runtime.getURL('img/features/alliance.png'),
    charts: browser.runtime.getURL('img/features/charts.png'),
    deploytransport: browser.runtime.getURL('img/features/deploytransport.png'),
    galaxy: browser.runtime.getURL('img/features/galaxy.png'),
    minetext: browser.runtime.getURL('img/features/minetext.png'),
    missingresources: browser.runtime.getURL('img/features/missingresources.png'),
    nextbuilds: browser.runtime.getURL('img/features/nextbuilds.png'),
    solarsat: browser.runtime.getURL('img/features/solarsat.png'),
    ship: browser.runtime.getURL('img/features/ship.png'),
    stats: browser.runtime.getURL('img/features/stats.png'),
    storagetime: browser.runtime.getURL('img/features/storagetime.png'),
    topeco: browser.runtime.getURL('img/features/topeco.png'),
    topfleet: browser.runtime.getURL('img/features/topfleet.png'),
    topgeneral: browser.runtime.getURL('img/features/topgeneral.png'),
    topresearch: browser.runtime.getURL('img/features/topresearch.png')
  },
  resources: {
    metal: browser.runtime.getURL('img/resources/metal.png'),
    crystal: browser.runtime.getURL('img/resources/crystal.png'),
    deuterium: browser.runtime.getURL('img/resources/deuterium.png')
  }
};
var imgScript = document.createElement('script');
imgScript.textContent = 'var uipp_images = ' + JSON.stringify(uipp_images) + ';';
(document.head || document.documentElement).appendChild(imgScript);
imgScript.parentNode.removeChild(imgScript);

// inject main script
var userscript = function () {
  'use strict';

  var defaultFeatures = {
    alliance: true,
    charts: true,
    deploytransport: true,
    galaxy: true,
    minetext: true,
    missingresources: true,
    nextbuilds: true,
    ship: true,
    solarsat: true,
    stats: true,
    storagetime: true,
    topeco: true,
    topfleet: true,
    topgeneral: true,
    topresearch: true
  };
  window._initializeUippConfig = function () {
    window.config = window._getConfig();
    window.config.players ||= {};
    window.config.universe ||= {};
    window.config.inprog ||= {};
    [
      ['ogame-universe-speed', 'speed'],
      ['ogame-universe-speed-fleet-peaceful', 'speedFleet']
    ].forEach(function ([meta, key]) {
      var value = Number(document.querySelector('meta[name="' + meta + '"]')?.content);
      if (Number.isFinite(value) && value > 0) window.config.universe[key] = value;
    });
    window._setConfigTradeRate();
    window._setConfigMyPlanets();
    window._parseResearchTab();

    window.config.features ||= {};
    for (var featureKey in defaultFeatures) {
      if (typeof window.config.features[featureKey] !== 'boolean') {
        window.config.features[featureKey] = defaultFeatures[featureKey];
      }
    }
  };
  window._initializeUippConfig();

  var features = window.config.features;

  // Add tabs in the left menu
  if (features.alliance) {
    window._addTabAlliance();
  }

  if (features.stats || features.charts || features.nextbuilds) {
    window._addTabStats();
  }

  if (features.topeco || features.topfleet || features.topgeneral || features.topresearch) {
    window._addTabTopflop();
  }

  window._addTabSettings();

  // Add static helpers
  window._addInprogParser();

  if (features.storagetime) {
    window._addCurrentPlanetStorageHelper();
  }

  if (features.deploytransport) {
    window._addPlanetFleetShortcuts();
  }

  // Add interval checkers
  if (features.galaxy) {
    window._addGalaxyPlayersPlanetsInterval();
  }

  if (features.minetext || features.missingresources || features.nextbuilds) {
    window._addCostsHelperInterval();
  }

  if (features.ship) {
    window._addShipHelperInterval();
  }

  if (features.solarsat) {
    window._addSolarSatHelperInterval();
  }

  // Nearby Player
  window._addPlanetsNotes();

  // Nearby Player
  window._addTabIdlePlayers();
  window._addTabNeighbors();

};

// inject user script into the document
var script = document.createElement('script');
script.textContent = '(' + userscript + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
