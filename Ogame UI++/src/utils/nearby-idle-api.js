var fn = function () {
  'use strict';

  const hour = 3600000;
  const day = 24 * hour;
  const retryDelay = 5 * 60000;
  const id = value => /^\d+$/.test(value || '');
  const integer = value => id(value) ? Number(value) : undefined;
  const records = (root, tag) => Array.from(root.getElementsByTagName(tag));
  const attempts = new Map();
  let pending;

  function readScores (root) {
    return Object.fromEntries(records(root, 'player').filter(node => id(node.getAttribute('id'))).map(node => [
      node.getAttribute('id'),
      { score: integer(node.getAttribute('score')), ships: integer(node.getAttribute('ships')) }
    ]));
  }

  const sources = {
    players: ['/api/players.xml', 'players', day, root =>
      Object.fromEntries(records(root, 'player')
        .filter(node => id(node.getAttribute('id')) && /^[iI]$/.test(node.getAttribute('status') || ''))
        .map(node => [node.getAttribute('id'), node.getAttribute('name') || '']))],
    planets: ['/api/universe.xml', 'universe', 7 * day, root => records(root, 'planet').flatMap(node => {
      const owner = node.getAttribute('player');
      const coords = node.getAttribute('coords')?.split(':').map(integer);
      return id(owner) && coords?.length === 3 && coords.every(value => value > 0) ? [[owner, ...coords]] : [];
    })],
    economy: ['/api/highscore.xml?category=1&type=1', 'highscore', hour, readScores],
    military: ['/api/highscore.xml?category=1&type=3', 'highscore', hour, readScores],
    server: ['/api/serverData.xml', 'serverData', day, root => {
      const text = tag => root.getElementsByTagName(tag)[0]?.textContent?.trim();
      const value = tag => integer(text(tag));
      const fuel = Number(text('globalDeuteriumSaveFactor'));
      return {
        galaxies: value('galaxies'), systems: value('systems'),
        speedFleet: value('speedFleetPeaceful') || value('speedFleet'),
        donutGalaxy: value('donutGalaxy'), donutSystem: value('donutSystem'),
        globalDeuteriumSaveFactor: Number.isFinite(fuel) && fuel > 0 ? fuel : undefined
      };
    }]
  };

  async function updateSource (cache, key, now) {
    if (cache[key]?.nextAt > now) return true;
    if (attempts.get(key) > now) return false;
    attempts.set(key, now + retryDelay);
    const [url, tag, interval, parse] = sources[key];
    try {
      const response = await fetch(url, {
        credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
        signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) return false;
      const root = new DOMParser().parseFromString(await response.text(), 'application/xml').documentElement;
      if (root.localName !== tag || root.querySelector('parsererror')) return false;
      const updatedAt = integer(root.getAttribute('timestamp')) * 1000;
      cache[key] = {
        data: parse(root),
        seenAt: Number.isFinite(updatedAt) && updatedAt > 0 ? Math.min(updatedAt, now) : now,
        nextAt: Number.isFinite(updatedAt) && updatedAt > 0 ?
          Math.max(now + retryDelay, Math.min(updatedAt, now) + interval) : now + interval
      };
      return true;
    } catch {
      return false;
    }
  }

  async function read () {
    const settings = window.config;
    const cache = (settings.nearbyIdleApi ||= {});
    const original = Object.values(cache);
    const results = await Promise.all(Object.keys(sources).map(key => updateSource(cache, key, Date.now())));
    if (window.config === settings && Object.values(cache).some((entry, index) => entry !== original[index])) {
      window._saveConfig();
    }
    const universe = { ...cache.server?.data, ...settings.universe };
    if (cache.server?.data) {
      for (const [key, value] of Object.entries(cache.server.data)) {
        if (value !== undefined && (key !== 'speedFleet' || !(Number(universe.speedFleet) > 0))) universe[key] = value;
      }
    }

    if (!cache.players || !cache.planets) {
      const rows = Object.entries(settings.players || {}).flatMap(([id, player]) =>
        /^[iI]$/.test(player.status) ? (player.planets || []).map(planet => ({ ...player, id, coords: planet.coords })) : []);
      return { rows, universe, seenAt: settings.lastPlayersUpdate, failed: true };
    }

    const names = cache.players.data;
    const rows = cache.planets.data.filter(([owner]) => Object.prototype.hasOwnProperty.call(names, owner))
      .map(([id, ...coords]) => ({
        id, coords, name: names[id],
        economyScore: cache.economy?.data[id]?.score,
        militaryScore: cache.military?.data[id]?.score,
        ships: cache.military?.data[id]?.ships
      }));
    return { rows, universe, seenAt: cache.players.seenAt, failed: results.includes(false) };
  }

  window._loadNearbyIdles = function () {
    pending ||= read().finally(() => { pending = null; });
    return pending;
  };
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
