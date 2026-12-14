var fn = function () {
  'use strict';
  window._getConfig = getConfig;
  window._saveConfig = saveConfig;
  window._resetConfig = resetConfig;
  window._escapeUippHtml = function (value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
  };
  const playerId = document.querySelector('meta[name="ogame-player-id"]')?.content;
  const legacyKey = 'og-enhancements';
  const configKey = legacyKey + '-' + (playerId || 'undefined');
  const recoveryPrefix = configKey + '-recovery';
  const maps = [
    'features', 'players', 'universe', 'inprog', 'history', 'planetNotes', 'ignoredPlanets',
    'idleFilters', 'nearbyIdleApi', 'planningResearchLevels', 'planningGoal'
  ];
  const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  let recovery = null;
  let readable = true;

  function decodeConfig (raw) {
    let config;
    try {
      config = JSON.parse(raw);
    } catch {
      return { config: {}, repaired: true };
    }
    if (!isRecord(config)) return { config: {}, repaired: true };

    let repaired = false;
    function discard (record, key) {
      delete record[key];
      repaired = true;
    }
    for (const key of [...maps, 'my']) {
      if (Object.hasOwn(config, key) && !isRecord(config[key])) discard(config, key);
    }
    if (Object.hasOwn(config, 'tradeRate')) {
      const rates = config.tradeRate;
      if (!Array.isArray(rates) || rates.length !== 3 ||
          rates.some(rate => !['number', 'string'].includes(typeof rate) || !Number.isFinite(Number(rate)) || Number(rate) <= 0)) {
        discard(config, 'tradeRate');
      }
    }
    if (config.my && Object.hasOwn(config.my, 'planets') && !isRecord(config.my.planets)) {
      discard(config.my, 'planets');
    }
    const planets = config.my?.planets || {};
    for (const [key, planet] of Object.entries(planets)) {
      if (!isRecord(planet) || !Array.isArray(planet.coords) || planet.coords.length !== 3) {
        discard(planets, key);
      } else if (planet.resources && (!isRecord(planet.resources) ||
          ['metal', 'crystal', 'deuterium'].some(resource => !isRecord(planet.resources[resource])))) {
        discard(planet, 'resources');
      }
    }
    for (const [key, player] of Object.entries(config.players || {})) {
      if (!isRecord(player)) discard(config.players, key);
      else if (player.planets !== undefined && !Array.isArray(player.planets)) discard(player, 'planets');
    }
    return { config, repaired };
  }

  function preserveOriginal () {
    if (recovery === null) return;
    let key = recoveryPrefix;
    let index = 0;
    let previous = localStorage.getItem(key);
    while (previous !== null && previous !== recovery) {
      key = recoveryPrefix + '-' + ++index;
      previous = localStorage.getItem(key);
    }
    if (previous === null) localStorage.setItem(key, recovery);
    recovery = null;
  }

  function writeConfig (config) {
    if (!readable) return false;
    try {
      preserveOriginal();
      localStorage.setItem(configKey, JSON.stringify(config));
      return true;
    } catch (error) {
      console.warn('OGame Colony Ledger could not save its configuration', error);
      return false;
    }
  }

  function saveConfig () {
    writeConfig(window.config);
  }

  function getConfig () {
    let current;
    let legacy;
    try {
      current = localStorage.getItem(configKey);
      legacy = current === null && /^\d+$/.test(playerId || '') ? localStorage.getItem(legacyKey) : null;
      readable = true;
    } catch (error) {
      readable = false;
      console.warn('OGame Colony Ledger could not read its configuration', error);
      return {};
    }
    const raw = current ?? legacy;
    if (raw === null) {
      recovery = null;
      return {};
    }

    const { config, repaired } = decodeConfig(raw);
    recovery = repaired ? raw : null;
    if (legacy !== null && writeConfig(config)) {
      try {
        localStorage.removeItem(legacyKey);
      } catch (error) {
        console.warn('OGame Colony Ledger could not remove its migrated configuration', error);
      }
    }
    return config;
  }

  function resetConfig () {
    try {
      localStorage.setItem(configKey, '{}');
      for (let index = localStorage.length - 1; index >= 0; index--) {
        const key = localStorage.key(index);
        if (key === recoveryPrefix || key?.startsWith(recoveryPrefix + '-')) localStorage.removeItem(key);
      }
      recovery = null;
      readable = true;
      window.config = {};
    } catch (error) {
      console.warn('OGame Colony Ledger could not reset its configuration', error);
    }
  }
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
