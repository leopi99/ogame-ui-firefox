(() => {
  'use strict';
  var _cachedResources = null;
  var initialResourceBar = null;

  window.uipp_readResourceBar = function () {
    const liveResources = typeof resourcesBar === 'undefined' ? null : resourcesBar?.resources;
    if (liveResources?.metal) return liveResources;
    if (!initialResourceBar) {
      const initialization = [...document.querySelectorAll('script')]
        .map(element => element.textContent.match(/reloadResources\((\{[\s\S]*?\})\s*\)\s*;/))
        .find(Boolean);
      try {
        initialResourceBar = initialization ? JSON.parse(initialization[1]).resources : null;
      } catch {
        initialResourceBar = null;
      }
    }
    return initialResourceBar;
  };

  window._getCurrentPlanetResources = function _getCurrentPlanetResources () {
    if (_cachedResources) {
      return _cachedResources;
    }

    var currentPlanetCoordinatesStr = '[' + window._getCurrentPlanetCoordinates().join(':') + ']';
    if ($('meta[name=ogame-planet-type]').attr('content') === 'moon') {
      currentPlanetCoordinatesStr += 'L';
    }

    var currentPlanet = window.config.my.planets[currentPlanetCoordinatesStr];
    var tradeRate = window.config.tradeRate;

    var resources = {
      lastUpdate: Date.now(),
      metal: {
        now: 0,
        max: 0,
        prod: null,
        worth: (
          (Math.min(tradeRate[0], tradeRate[1], tradeRate[2]) / tradeRate[0]) *
          Math.max(tradeRate[0], tradeRate[1], tradeRate[2]) * 100
        ) / 100,
        level: currentPlanet?.resources?.metal?.level ?? 0
      },
      crystal: {
        now: 0,
        max: 0,
        prod: null,
        worth: (
          (Math.min(tradeRate[0], tradeRate[1], tradeRate[2]) / tradeRate[1]) *
          Math.max(tradeRate[0], tradeRate[1], tradeRate[2]) * 100
        ) / 100,
        level: currentPlanet?.resources?.crystal?.level ?? 0
      },
      deuterium: {
        now: 0,
        max: 0,
        prod: null,
        worth: (
          (Math.min(tradeRate[0], tradeRate[1], tradeRate[2]) / tradeRate[2]) *
          Math.max(tradeRate[0], tradeRate[1], tradeRate[2]) * 100
        ) / 100,
        level: currentPlanet?.resources?.deuterium?.level ?? 0
      }
    };

    const dataResources = window.uipp_readResourceBar();
    if (!dataResources?.metal || !dataResources.crystal || !dataResources.deuterium) return null;
    resources.energy = dataResources.energy?.amount ?? null;

    for (const resource of ['metal', 'crystal', 'deuterium']) {
      const data = dataResources[resource];
      resources[resource].now = data.amount;
      resources[resource].max = data.storage;
      if (Number.isFinite(data.production)) {
        resources[resource].prod = data.production;
        continue;
      }
      const tooltip = document.createElement('template');
      tooltip.setHTML(data.tooltip?.split('|', 2).pop() || '');
      const label = tooltip.content.querySelectorAll('tr')[2]?.querySelector('td span')?.textContent || '';
      const rate = parseInt(label.replace(/−/g, '-').replace(/[^\d-]/g, ''), 10);
      if (Number.isFinite(rate)) resources[resource].prod = rate / 3600;
    }

    const productionSettings = window.uipp_resourceSettings?.forEstimate(currentPlanet, resources);
    if (productionSettings) {
      const onResourceSettings = Boolean(document.querySelector('table.listOfResourceSettingsPerPlanet'));
      resources.energy ??= productionSettings.energy.balance;
      for (const resource of ['metal', 'crystal', 'deuterium']) {
        if (!Number.isFinite(dataResources[resource].production)) {
          resources[resource].prod = productionSettings.hourly[resource] / 3600;
        }
        const level = productionSettings.mines?.[resource]?.level;
        if (onResourceSettings && Number.isInteger(level)) resources[resource].level = level;
      }
    }

    // if on the resources page, update the planet's resource levels
    if (document.location.search.indexOf('supplies') !== -1) {
      // get mines level
      resources.metal.level = parseInt($('#producers li[data-technology="1"] .level').data('value'));
      resources.crystal.level = parseInt($('#producers li[data-technology="2"] .level').data('value'));
      resources.deuterium.level = parseInt($('#producers li[data-technology="3"] .level').data('value'));
    }

    if (currentPlanet) {
      currentPlanet.resources = resources;
      window._saveConfig();
    }

    _cachedResources = resources;
    return resources;
  };
})();
