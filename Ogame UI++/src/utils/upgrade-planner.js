var fn = function () {
  'use strict';

  const resources = ['metal', 'crystal', 'deuterium'];
  const mines = { 1: 'metal', 2: 'crystal', 3: 'deuterium' };
  const research = { 122: 'plasma', 124: 'astrophysics' };
  const requirements = {
    122: { 31: 4, 113: 8, 120: 10, 121: 5 },
    124: { 31: 3, 106: 4, 117: 3 }
  };
  const day = 86400;

  function number (value) {
    return value == null || String(value).trim() === '' ? null :
      (Number.isFinite(Number(value)) ? Number(value) : null);
  }

  function duration (value) {
    const parts = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(value || '');
    if (!parts || !parts.slice(1).some(Boolean)) return null;
    return (Number(parts[1]) || 0) * day + (Number(parts[2]) || 0) * 3600 +
      (Number(parts[3]) || 0) * 60 + (Number(parts[4]) || 0);
  }

  function project (planetResources, seconds) {
    const balances = {};
    for (const resource of resources) {
      const { now, max, prod } = planetResources[resource];
      const ceiling = Math.max(now, max === null ? Infinity : max);
      balances[resource] = {
        now: now === null || (prod === null && seconds > 0) ? null :
          Math.max(0, Math.min(ceiling, now + prod * seconds)),
        max,
        prod
      };
    }
    return balances;
  }

  function snapshot (planetResources, at, currentPlanet) {
    const balances = {};
    for (const resource of resources) {
      const source = planetResources[resource] || {};
      balances[resource] = { now: number(source.now), max: number(source.max), prod: number(source.prod) };
    }
    const recorded = number(planetResources.lastUpdate);
    const projected = project(balances, recorded === null ? 0 : Math.max(0, (at - recorded) / 1000));
    if (currentPlanet && typeof resourcesBar !== 'undefined') {
      for (const resource of resources) {
        const live = resourcesBar?.resources?.[resource];
        projected[resource].now = number(live?.amount) ?? projected[resource].now;
        projected[resource].max = number(live?.storage) ?? projected[resource].max;
      }
    }
    return projected;
  }

  function availability (balances, costs) {
    let seconds = 0;
    let limiting = null;
    const blockers = [];
    for (const resource of resources) {
      const cost = costs[resource];
      if (cost === 0) continue;

      const { now, max, prod } = balances[resource];
      let reason;
      if (now === null || !Number.isFinite(cost) || cost < 0) reason = 'UNKNOWN';
      else if (now >= cost) continue;
      else if (max !== null && cost > max) reason = 'STORAGE';
      else if (prod !== null && prod <= 0) reason = 'PRODUCTION';
      else if (max === null || prod === null) reason = 'UNKNOWN';
      else {
        const wait = (cost - now) / prod;
        if (wait > seconds) {
          seconds = wait;
          limiting = resource;
        }
      }
      if (reason) blockers.push({ resource, reason });
    }

    if (!blockers.length && seconds > 0) {
      for (const resource of resources) {
        const { now, prod } = balances[resource];
        if (!costs[resource]) continue;
        if (prod === null) blockers.push({ resource, reason: 'UNKNOWN' });
        else if (prod < 0 && seconds > (now - costs[resource]) / -prod) {
          blockers.push({ resource, reason: 'DEPLETION' });
        }
      }
    }

    return { seconds: blockers.length ? Infinity : seconds, limiting, blockers };
  }

  function simulate (balances, steps) {
    let elapsed = 0;
    let result;
    for (let index = 0; index < steps.length; index++) {
      const step = steps[index];
      const ready = availability(balances, step.costs);
      const start = elapsed + ready.seconds;
      const finish = Number.isFinite(step.duration) ? start + step.duration : null;
      result = { ...ready, start, finish, index };
      if (!Number.isFinite(finish) || index === steps.length - 1) return result;

      balances = project(balances, ready.seconds);
      for (const resource of resources) {
        if (step.costs[resource] > 0) {
          balances[resource].now = Math.max(0, balances[resource].now - step.costs[resource]);
        }
      }
      balances = project(balances, step.duration);
      if (step.mine && step.gain !== null) balances[step.mine].prod += step.gain;
      elapsed = finish;
    }
    return result;
  }

  function modeledCosts (type, level) {
    const costs = window.uipp_getCost(type, level - 1);
    return Object.fromEntries(resources.map((resource, index) => [resource, Math.floor(costs[index])]));
  }

  function mineGain (planet, mine, level) {
    if (!window.config.universe || !(Number(window.config.universe.speed) > 0)) return null;
    const observed = number(planet.resources[mine].prod);
    const before = window.uipp_getProduction(mine, level - 1, planet.averageTemp);
    const after = window.uipp_getProduction(mine, level, planet.averageTemp);
    if (!Number.isFinite(before) || !Number.isFinite(after) || observed === null || observed < 0) return null;
    if (level > 1 && (before <= 0 || observed === 0)) return null;
    return Math.max(0, (after - before) * (level > 1 ? observed / before : 1 / 3600));
  }

  function mineEnergy (mine, level) {
    const factor = mine === 'deuterium' ? 20 : 10;
    const consumption = n => Math.ceil(factor * n * 1.1 ** n);
    return consumption(level) - consumption(level - 1);
  }

  function canPlan (id) {
    return (id > 0 && id < 200) || (id >= 11000 && id < 15000);
  }

  function planetKey () {
    const moon = document.querySelector('meta[name=ogame-planet-type][content=moon]');
    return '[' + window._getCurrentPlanetCoordinates().join(':') + ']' + (moon ? 'L' : '');
  }

  function readLevels () {
    const settings = window.config;
    const planet = settings.my.planets[planetKey()];
    if (!planet) return;
    let changed = false;
    for (const technology of document.querySelectorAll('.technology[data-technology], #producers li[data-technology]')) {
      const id = Number(technology.dataset.technology);
      const level = number(technology.querySelector('.level')?.dataset.value);
      if (!canPlan(id) || !Number.isInteger(level) || level < 0) continue;
      const levels = id >= 100 && id < 200 ?
        (settings.planningResearchLevels ||= {}) : (planet.planningLevels ||= {});
      if (levels[id] !== level) {
        levels[id] = level;
        changed = true;
      }
    }
    if (changed) window._saveConfig();
  }

  function knownLevel (planet, id) {
    const settings = window.config;
    if (id >= 100 && id < 200) {
      const legacy = { 122: settings.plasmaTech, 124: settings.astroTech };
      return number(settings.planningResearchLevels?.[id] ?? legacy[id]);
    }

    const visible = number(planet.planningLevels?.[id]);
    if (visible !== null) return visible;
    const level = number(planet.resources[mines[id]]?.level);
    // Older snapshots use zero for mines whose levels were never observed.
    return level > 0 ? level : null;
  }

  function observe (detail, costs) {
    if (!detail) return;
    const id = Number(detail.dataset.technologyId);
    const planet = window.config.my.planets[planetKey()];
    if (!planet || !canPlan(id)) return;
    const level = number(detail.querySelector('.information .level')?.dataset.value);
    const name = detail.querySelector('h3')?.textContent.trim();
    if (!name || !Number.isInteger(level) || level < 1) return;

    const records = (planet.planningUpgrades ||= {});
    const technology = document.querySelector('.technology[data-technology="' + id + '"]');
    const record = {
      level,
      name,
      costs,
      duration: duration(detail.querySelector('.build_duration time')?.dateTime),
      energy: number(detail.querySelector('.additional_energy_consumption .value')?.dataset.value),
      requiredEnergy: number(detail.querySelector('.costs .energy')?.dataset.value),
      requirementsText: detail.querySelector('.requirements, .prerequisites')?.textContent.trim().replace(/\s+/g, ' ') || '',
      unavailable: technology?.dataset.status === 'off' || technology?.classList.contains('off') || false
    };
    if (JSON.stringify(records[id]) !== JSON.stringify(record)) {
      records[id] = record;
      window._saveConfig();
    }
  }

  function candidates (planet) {
    const result = [];
    const ids = new Set([...Object.keys(mines), ...Object.keys(research), ...Object.keys(planet.planningUpgrades || {})]);
    for (const key of ids) {
      const id = Number(key);
      const mine = mines[id];
      const type = mine || research[id];
      const observed = planet.planningUpgrades?.[id];
      const current = knownLevel(planet, id);
      if (current === null && !observed) continue;
      const next = current === null ? observed.level : current + 1;
      const detail = observed?.level === next ? observed : null;
      if (!type && !detail) continue;

      const requiredLevels = Object.entries(requirements[id] || {}).map(([requiredId, level]) => ({
        id: requiredId, level, current: knownLevel(planet, Number(requiredId))
      })).filter(required => required.current === null || required.current < required.level);
      const timerKey = mine ? '[' + planet.coords.join(':') + ']-' + mine : ({ 122: 'plasma', 124: 'astro' })[id];
      result.push({
        id,
        next,
        name: detail?.name || type,
        mine,
        costs: detail?.costs || modeledCosts(type, next),
        estimatedCost: !detail,
        duration: detail?.duration ?? null,
        energy: detail?.energy ?? (mine ? mineEnergy(mine, next) : null),
        energyBalance: number(planet.resources.energy),
        requiredEnergy: detail?.requiredEnergy ?? null,
        gain: mine ? mineGain(planet, mine, next) : null,
        requiredLevels,
        requirementsText: detail?.requirementsText || '',
        requirementsKnown: !!(mine || requirements[id] || detail?.requirementsText),
        unavailable: !!detail?.unavailable,
        inProgress: (window.config.inprog?.[timerKey] || 0) > Date.now()
      });
    }
    return result;
  }

  window.uipp_upgradePlanner = { resources, day, number, duration, snapshot, availability, simulate, readLevels, observe, candidates };
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
