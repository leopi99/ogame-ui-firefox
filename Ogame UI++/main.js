(() => {
  'use strict';

  // Only the URL of bundled assets crosses from the isolated extension world.
  const assetRoot = document.documentElement.dataset.uippAssetRoot;
  if (!/^(?:chrome|moz)-extension:\/\/[a-z0-9-]+\/$/.test(assetRoot)) return;
  const image = path => assetRoot + path;
  window.uipp_images = {
    stay: image('img/mission-stay.jpg'),
    ship: image('img/mission-ship.jpg'),
    metal: image('img/mine-metal.png'),
    crystal: image('img/mine-crystal.png'),
    deuterium: image('img/mine-deuterium.png'),
    astrophysics: image('img/tech-astro.png'),
    plasma: image('img/tech-plasma.png'),
    features: {
      alliance: image('img/features/alliance.png'),
      charts: image('img/features/charts.png'),
      deploytransport: image('img/features/deploytransport.png'),
      galaxy: image('img/features/galaxy.png'),
      minetext: image('img/features/minetext.png'),
      missingresources: image('img/features/missingresources.png'),
      nextbuilds: image('img/features/nextbuilds.png'),
      solarsat: image('img/features/solarsat.png'),
      ship: image('img/features/ship.png'),
      stats: image('img/features/stats.png'),
      storagetime: image('img/features/storagetime.png'),
      topeco: image('img/features/topeco.png'),
      topfleet: image('img/features/topfleet.png'),
      topgeneral: image('img/features/topgeneral.png'),
      topresearch: image('img/features/topresearch.png')
    },
    resources: {
      metal: image('img/resources/metal.png'),
      crystal: image('img/resources/crystal.png'),
      deuterium: image('img/resources/deuterium.png')
    }
  };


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
    if (window.uipp_resourceSettings.capture()) window._getCurrentPlanetResources();
    window.uipp_captureDefenseBonuses();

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
})();
