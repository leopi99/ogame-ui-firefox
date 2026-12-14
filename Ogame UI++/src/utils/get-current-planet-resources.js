var fn = function () {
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
        prod: 0,
        worth: (
          (Math.min(tradeRate[0], tradeRate[1], tradeRate[2]) / tradeRate[0]) *
          Math.max(tradeRate[0], tradeRate[1], tradeRate[2]) * 100
        ) / 100,
        level: (currentPlanet && currentPlanet.resources) ? currentPlanet.resources.metal.level : 0
      },
      crystal: {
        now: 0,
        max: 0,
        prod: 0,
        worth: (
          (Math.min(tradeRate[0], tradeRate[1], tradeRate[2]) / tradeRate[1]) *
          Math.max(tradeRate[0], tradeRate[1], tradeRate[2]) * 100
        ) / 100,
        level: (currentPlanet && currentPlanet.resources) ? currentPlanet.resources.crystal.level : 0
      },
      deuterium: {
        now: 0,
        max: 0,
        prod: 0,
        worth: (
          (Math.min(tradeRate[0], tradeRate[1], tradeRate[2]) / tradeRate[2]) *
          Math.max(tradeRate[0], tradeRate[1], tradeRate[2]) * 100
        ) / 100,
        level: (currentPlanet && currentPlanet.resources) ? currentPlanet.resources.deuterium.level : 0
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
      resources[resource].prod = parseInt(label.replace(/−/g, '-').replace(/[^\d-]/g, ''), 10) / 3600;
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
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
