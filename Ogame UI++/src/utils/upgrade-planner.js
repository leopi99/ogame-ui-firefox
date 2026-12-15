(() => {
  'use strict';

  const resources = ['metal', 'crystal', 'deuterium'];
  const mines = { 1: 'metal', 2: 'crystal', 3: 'deuterium' };
  const research = { 122: 'plasma', 124: 'astrophysics' };
  // Percentage points of mine production added by one level.
  const productionBonuses = {
    122: [1, 0.66, 0.33],
    11106: [1.5, 0, 0],
    11108: [0, 1.5, 1],
    12106: [2, 0, 0],
    12109: [0, 2, 0],
    12110: [0, 0, 2],
    13110: [0, 0, 2],
    11202: [0.06, 0.06, 0.06],
    11208: [0.06, 0.06, 0.06],
    12202: [0, 0.08, 0],
    12203: [0, 0, 0.08],
    12205: [0.08, 0.08, 0.08],
    12207: [0.08, 0, 0],
    12210: [0.08, 0, 0],
    12211: [0, 0.08, 0],
    12212: [0, 0, 0.08],
    13201: [0, 0, 0.08],
    13206: [0.06, 0.06, 0.06],
    13213: [0.06, 0.06, 0.06],
    14202: [0, 0, 0.08],
    14212: [0.06, 0.06, 0.06]
  };
  const requirements = {
    106: { 31: 3 },
    113: { 31: 1 },
    117: { 31: 2, 113: 1 },
    120: { 31: 1, 113: 2 },
    121: { 31: 4, 113: 4, 120: 5 },
    122: { 31: 4, 113: 8, 120: 10, 121: 5 },
    124: { 31: 3, 106: 4, 117: 3 }
  };
  const milestoneCosts = {
    31: [200, 400, 200],
    106: [200, 1000, 200],
    113: [0, 800, 400],
    117: [2000, 4000, 600],
    120: [200, 100, 0],
    121: [1000, 300, 100]
  };
  const goalIds = [124, 122, 1, 2, 3];
  const maxGoalLevel = 40;
  const defenseUnits = [
    { id: 401, role: 'LIGHT', cost: [2000, 0, 0] },
    { id: 402, role: 'LIGHT', cost: [1500, 500, 0] },
    { id: 404, role: 'HEAVY', cost: [20000, 15000, 2000] },
    { id: 406, role: 'HEAVY', cost: [50000, 50000, 30000] },
    { id: 407, role: 'SHIELD', cost: [10000, 10000, 0], single: true },
    { id: 408, role: 'SHIELD', cost: [50000, 50000, 0], single: true }
  ];
  const day = 86400;
  const idleQueueMaxAge = 15 * 60 * 1000;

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

  function projectAmount (now, max, prod, seconds) {
    const ceiling = Math.max(now, max === null ? Infinity : max);
    return now === null || (prod === null && seconds > 0) ? null :
      Math.max(0, Math.min(ceiling, now + prod * seconds));
  }

  function trackAmount () {
    let sample;
    return (amount, max, prod, now, firstSeen = now) => {
      // Some resource bar values stay fixed between updates. Keep the time of the last reading.
      if (!sample || sample.amount !== amount || sample.max !== max || sample.prod !== prod) {
        sample = { amount, max, prod, at: sample ? now : firstSeen };
      }
      if (prod === null) return amount;
      return projectAmount(amount, max, prod, Math.max(0, (now - sample.at) / 1000));
    };
  }

  function project (planetResources, seconds) {
    const balances = {};
    for (const resource of resources) {
      const { now, max, prod } = planetResources[resource];
      balances[resource] = { now: projectAmount(now, max, prod, seconds), max, prod };
    }
    return balances;
  }

  function snapshot (planetResources, at, currentPlanet, tracked) {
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
        const balance = projected[resource];
        const amount = number(live?.amount);
        const max = number(live?.storage) ?? balance.max;
        const prod = number(live?.production) ?? balance.prod;
        if (tracked && amount !== null) {
          const previous = balances[resource];
          const sameReading = amount === previous.now && max === previous.max && prod === previous.prod;
          balance.now = tracked[resource](amount, max, prod, at, sameReading ? recorded ?? at : at);
        } else {
          if (tracked) tracked[resource](null, max, prod, at);
          balance.now = amount ?? balance.now;
        }
        balance.max = max;
        balance.prod = prod;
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

  function queueTimings () {
    try {
      return JSON.parse(document.documentElement.getAttribute('data-uipp-queue-timings')) || {};
    } catch {
      return {};
    }
  }

  function queueSlot (timings, technologyId, planetId, at) {
    let key;
    if (technologyId >= 100 && technologyId < 200) {
      key = 'research:global';
    } else if (planetId) {
      const family = Math.floor(technologyId / 100);
      if (technologyId > 0 && technologyId < 100) key = 'building:' + planetId;
      if (technologyId === 212) key = 'shipyard:' + planetId;
      if ([111, 121, 131, 141].includes(family)) key = 'lfbuilding:' + planetId;
      if ([112, 122, 132, 142].includes(family)) key = 'lfresearch:' + planetId;
    }
    const record = key && timings[key];
    if (record?.endAt === null && Number.isFinite(record.seenAt) && at - record.seenAt < idleQueueMaxAge) {
      return { seconds: 0, status: 'idle', seenAt: record.seenAt };
    }
    if (Number.isFinite(record?.endAt) && record.endAt > at) {
      return { seconds: (record.endAt - at) / 1000, status: record.partial ? 'partial' : 'busy', seenAt: record.seenAt };
    }
    // An elapsed estimate does not confirm that the slot is now free.
    return { seconds: 0, status: 'unknown' };
  }

  function startEstimate (balances, costs, slotWait = 0) {
    const ready = availability(balances, costs);
    const atSlot = slotWait > 0 ? availability(project(balances, slotWait), costs) : ready;
    if (slotWait > 0 && Number.isFinite(ready.seconds)) {
      for (const blocker of atSlot.blockers) {
        if (blocker.reason === 'PRODUCTION' && balances[blocker.resource].prod < 0) {
          blocker.reason = 'DEPLETION';
        }
      }
    }
    return { ready, atSlot, seconds: slotWait + atSlot.seconds };
  }

  function timeline (balances, steps) {
    let elapsed = 0;
    const results = [];
    for (let index = 0; index < steps.length; index++) {
      const step = steps[index];
      const slotWait = Math.max(0, (step.slot?.seconds ?? 0) - elapsed);
      const estimate = startEstimate(balances, step.costs, slotWait);
      const start = elapsed + estimate.seconds;
      const finish = Number.isFinite(step.duration) ? start + step.duration : null;
      results.push({ ...estimate.atSlot, ready: estimate.ready, elapsed, start, finish, index });
      if (!Number.isFinite(finish) || index === steps.length - 1) break;

      balances = project(balances, estimate.seconds);
      for (const resource of resources) {
        if (step.costs[resource] > 0) {
          balances[resource].now = Math.max(0, balances[resource].now - step.costs[resource]);
        }
      }
      balances = project(balances, step.duration);
      if (step.mine && step.gain !== null) balances[step.mine].prod += step.gain;
      elapsed = finish;
    }
    return results;
  }

  function simulate (balances, steps) {
    return timeline(balances, steps).at(-1);
  }

  function resourceCosts (costs) {
    return Object.fromEntries(resources.map((resource, index) => [resource, costs[index]]));
  }

  function modeledCosts (type, level) {
    const costs = window.uipp_getCost(type, level - 1);
    return resourceCosts(costs.map(value => type === 'astrophysics' ? Math.round(value / 100) * 100 : Math.floor(value)));
  }

  function mineGrowth (level) {
    return 1.1 * (level + 1) / level - 1;
  }

  function mineReading (settings, mine, level) {
    const reading = settings?.mines?.[mine];
    return level > 0 && reading?.level === level ? reading : null;
  }

  function mineGain (planet, mine, level, reading) {
    if (Number.isFinite(reading?.hourly) && reading.hourly >= 0) {
      return reading.hourly * mineGrowth(level - 1) / 3600;
    }
    if (!window.config.universe || !(Number(window.config.universe.speed) > 0)) return null;
    const observed = number(planet.resources[mine].prod);
    const before = window.uipp_getProduction(mine, level - 1, planet.averageTemp);
    const after = window.uipp_getProduction(mine, level, planet.averageTemp);
    if (!Number.isFinite(before) || !Number.isFinite(after) || observed === null || observed < 0) return null;
    if (level > 1 && (before <= 0 || observed === 0)) return null;
    return Math.max(0, (after - before) * (level > 1 ? observed / before : 1 / 3600));
  }

  function mineEnergy (mine, level, reading) {
    if (Number.isFinite(reading?.energy) && reading.energy <= 0) {
      return Math.ceil(-reading.energy * mineGrowth(level - 1));
    }
    const factor = mine === 'deuterium' ? 20 : 10;
    const consumption = n => Math.ceil(factor * n * 1.1 ** n);
    return consumption(level) - consumption(level - 1);
  }

  function baseMineOutput (planet, resource, level, speed) {
    if (level === 0) return 0;
    const position = Number(planet.coords[2]);
    const production = level * 1.1 ** level * speed / 3600;
    if (resource === 'metal') {
      const positionBonus = { 6: 1.17, 7: 1.23, 8: 1.35, 9: 1.23, 10: 1.17 };
      return 30 * production * (positionBonus[position] || 1);
    }
    if (resource === 'crystal') {
      const positionBonus = { 1: 1.4, 2: 1.3, 3: 1.2 };
      return 20 * production * (positionBonus[position] || 1);
    }
    const average = number(planet.averageTemp);
    return average === null ? null : 10 * production * (1.44 - 0.004 * (average + 20));
  }

  function productionGain (planet, plan, planets, lifeformBonus) {
    const totals = Object.fromEntries(resources.map(resource => [resource, 0]));
    if (plan.mine) {
      if (plan.gain === null || plan.energyBalance === null || plan.energyBalance < plan.energy) return null;
      totals[plan.mine] = plan.gain;
      return { totals, partial: false };
    }

    const speed = number(window.config.universe?.speed);
    if (!(speed > 0) || (!plan.globalProduction &&
        (plan.energy === null || plan.energyBalance === null || plan.energyBalance < Math.max(0, plan.energy)))) return null;
    const affected = plan.globalProduction ? planets : [planet];
    const multiplier = plan.id >= 11200 && plan.globalProduction ? 1 + lifeformBonus / 100 : 1;
    let partial = false;
    let measured = false;
    for (const colony of affected) {
      const energy = number(colony.resources.energy);
      const settings = window.uipp_resourceSettings?.forEstimate(colony);
      resources.forEach((resource, index) => {
        const bonus = plan.productionBonus[index];
        if (!bonus) return;
        const level = knownLevel(colony, index + 1);
        const reading = mineReading(settings, resource, level);
        if (energy >= 0 && energy !== null && Number.isFinite(reading?.hourly) && reading.hourly >= 0) {
          totals[resource] += reading.hourly * bonus * multiplier / (3600 * 100);
          measured = true;
          return;
        }
        const base = level === null ? null : baseMineOutput(colony, resource, level, speed);
        const observed = number(colony.resources[resource]?.prod);
        if (energy === null || energy < 0 || !Number.isFinite(base) || observed === null) {
          partial = true;
          return;
        }
        measured = true;
        const output = resource === 'deuterium' ? base : Math.min(base, Math.max(0, observed));
        totals[resource] += output * bonus * multiplier / 100;
      });
    }
    return measured ? { totals, partial } : null;
  }

  function energyShortfall (plan) {
    return plan.energy !== null && plan.energy > 0 && plan.energyBalance !== null && plan.energy > plan.energyBalance;
  }

  function blocked (plan) {
    return plan.unavailable || plan.requiredLevels.some(required => required.current !== null && required.current < required.level);
  }

  function compareProduction (planet, plan, { balances, slot, worth, planets, lifeformBonus }) {
    const estimate = startEstimate(balances, plan.costs, slot.seconds);
    const start = blocked(plan) || plan.inProgress ? Infinity : estimate.seconds;
    const end = plan.duration === null ? Infinity : start + plan.duration;
    const price = resources.reduce((sum, resource) => sum + plan.costs[resource] * worth[resource], 0);
    const gain = productionGain(planet, plan, planets, lifeformBonus);
    const gainWorth = gain ? resources.reduce((sum, resource) => sum + gain.totals[resource] * worth[resource], 0) : 0;
    const payback = gainWorth > 0 && price >= 0 && !gain.partial ? price / gainWorth : Infinity;
    const extraSeconds = gain && Number.isFinite(end) ? Math.max(0, 7 * day - end) : null;
    return {
      planet, plan, estimate, slot, start, payback, gain, extraSeconds,
      extraWorth: extraSeconds === null || gain.partial ? -Infinity : extraSeconds * gainWorth
    };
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
    const observedDefense = {};
    for (const technology of document.querySelectorAll('.technology[data-technology], #producers li[data-technology]')) {
      const id = Number(technology.dataset.technology);
      const level = number(technology.querySelector('.level')?.dataset.value);
      if (((id >= 401 && id <= 408) || id === 502 || id === 503) && technology.getClientRects().length) {
        const status = technology.dataset.status;
        const amount = technology.querySelector('.level, .amount');
        const displayed = amount?.textContent.trim().replace(/[\s.,'’]/g, '');
        const count = Number.isSafeInteger(level) ? level : number(amount?.dataset.value) ??
          (/^\d+$/.test(displayed) ? number(displayed) : null);
        observedDefense[id] = {
          ...planet.planningDefense?.[id],
          count: Number.isSafeInteger(count) && count >= 0 ? count : null,
          name: technology.getAttribute('aria-label')?.trim() || null,
          locked: status === 'off' || technology.classList.contains('off') ? true :
            ['on', 'active', 'disabled'].includes(status) || technology.classList.contains('on') ? false : null
        };
        continue;
      }
      if (!canPlan(id) || !Number.isInteger(level) || level < 0) continue;
      const levels = id >= 100 && id < 200 ?
        (settings.planningResearchLevels ||= {}) : (planet.planningLevels ||= {});
      if (levels[id] !== level) {
        levels[id] = level;
        changed = true;
      }
    }
    if (Object.keys(observedDefense).length) {
      planet.planningDefense = { ...planet.planningDefense, ...observedDefense };
      planet.planningDefenseAt = Date.now();
      changed = true;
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
    if (planet && id === 212) {
      const count = number(detail.querySelector('input#build_amount, .build_amount input, input#number')?.value);
      if (count !== null && count !== 1) return;
      const energy = detail.querySelector('.production_info .time .undermark, #ago_items_production > span');
      const output = number(energy?.dataset.value) ??
        number(energy?.textContent.replace(/[()+\s.,'’]/g, ''));
      const technology = document.querySelector('.technology[data-technology="212"]');
      const record = {
        output: output > 0 ? output : null, costs,
        duration: duration(detail.querySelector('.build_duration time')?.dateTime),
        locked: technology?.dataset.status === 'off' || technology?.classList.contains('off') || false
      };
      if (JSON.stringify(planet.planningSatellite) !== JSON.stringify(record)) {
        planet.planningSatellite = record;
        window._saveConfig();
      }
      return;
    }
    if (planet && defenseUnits.some(unit => unit.id === id)) {
      const count = number(detail.querySelector('input#build_amount, .build_amount input')?.value);
      if (count !== null && count !== 1) return;
      const records = (planet.planningDefense ||= {});
      records[id] = { ...records[id], costs, name: detail.querySelector('h3')?.textContent.trim() || records[id]?.name };
      window._saveConfig();
      return;
    }
    if (!planet || !canPlan(id)) return;
    const level = number(detail.querySelector('.information .level')?.dataset.value);
    const name = detail.querySelector('h3')?.textContent.trim();
    if (!name || !Number.isInteger(level) || level < 1) return;

    const records = (planet.planningUpgrades ||= {});
    const technology = document.querySelector('.technology[data-technology="' + id + '"]');
    const energy = detail.querySelector('.additional_energy_consumption .value');
    const energyText = energy?.textContent.replace(/[\s.,'’]/g, '').replace('−', '-');
    const record = {
      level,
      name,
      costs,
      duration: duration(detail.querySelector('.build_duration time')?.dateTime),
      energy: number(energy?.dataset.value) ?? (/^[+-]?\d+$/.test(energyText) ? Number(energyText) : null),
      requiredEnergy: number(detail.querySelector('.costs .energy')?.dataset.value),
      requirementsText: detail.querySelector('.requirements, .prerequisites')?.textContent.trim().replace(/\s+/g, ' ') || '',
      unavailable: technology?.dataset.status === 'off' || technology?.classList.contains('off') || false
    };
    if (JSON.stringify(records[id]) !== JSON.stringify(record)) {
      records[id] = record;
      window._saveConfig();
    }
  }

  function goalPath (planet, id, target) {
    if (!goalIds.includes(id) || !Number.isInteger(target) || target < 1 || target > maxGoalLevel) return null;
    const current = knownLevel(planet, id);
    const scheduled = new Map();
    const unknownLevels = new Map();
    const steps = [];

    function visit (technology, level) {
      const observed = knownLevel(planet, technology);
      const planned = scheduled.get(technology) ?? observed;
      if (planned !== null && planned >= level) return;
      for (const [required, minimum] of Object.entries(requirements[technology] || {})) {
        visit(Number(required), minimum);
      }
      if (planned === null) {
        unknownLevels.set(technology, Math.max(level, unknownLevels.get(technology) || 0));
        return;
      }
      const detail = planet.planningUpgrades?.[technology];
      const timerKey = mines[technology] ? '[' + planet.coords.join(':') + ']-' + mines[technology] :
        ({ 122: 'plasma', 124: 'astro' })[technology];
      for (let next = planned + 1; next <= level; next++) {
        const exact = detail?.level === next ? detail : null;
        const base = milestoneCosts[technology];
        steps.push({
          id: technology,
          next,
          costs: exact?.costs || (base ? resourceCosts(base.map(value => value * 2 ** (next - 1))) :
            modeledCosts(research[technology] || mines[technology], next)),
          duration: exact?.duration ?? null,
          estimatedCost: !exact,
          inProgress: next === observed + 1 && (window.config.inprog?.[timerKey] || 0) > Date.now()
        });
      }
      scheduled.set(technology, level);
    }

    visit(id, target);
    return { current, steps, unknownLevels: [...unknownLevels] };
  }

  function defenseOptions (planet, balances, role, quantity) {
    return defenseUnits.filter(unit => unit.role === role).map(unit => {
      const snapshot = planet.planningDefense?.[unit.id];
      const count = snapshot?.count ?? null;
      const unitCosts = snapshot?.costs || resourceCosts(unit.cost);
      const batch = unit.single ? 1 : quantity;
      const costs = resourceCosts(resources.map(resource => unitCosts[resource] * batch));
      const ready = availability(balances, costs);
      const complete = unit.single && count > 0;
      const usable = snapshot?.locked === false && !complete && (!unit.single || count === 0);
      const maximum = Math.min(...resources.filter(resource => unitCosts[resource] > 0)
        .map(resource => balances[resource].now === null ? NaN : Math.floor(balances[resource].now / unitCosts[resource])));
      return { ...unit, name: snapshot?.name, count, costs, batch, ready, complete, usable,
        locked: snapshot?.locked ?? null, estimatedCost: !snapshot?.costs,
        affordable: Number.isFinite(maximum) ? (unit.single ? Math.min(1, maximum) : maximum) : null };
    });
  }

  function candidates (planet) {
    const result = [];
    const settings = window.uipp_resourceSettings?.forEstimate(planet);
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
      const productionBonus = productionBonuses[id];
      const globalProduction = id === 122 || !!productionBonus && Math.floor(id / 100) % 10 === 2;
      const reading = mine ? mineReading(settings, mine, current) : null;
      result.push({
        id,
        next,
        name: detail?.name || type,
        mine,
        costs: detail?.costs || modeledCosts(type, next),
        estimatedCost: !detail,
        duration: detail?.duration ?? null,
        energy: detail?.energy ?? (mine ? mineEnergy(mine, next, reading) : (globalProduction ? 0 : null)),
        energyBalance: settings?.energy.balance ?? number(planet.resources.energy),
        requiredEnergy: detail?.requiredEnergy ?? null,
        gain: mine ? mineGain(planet, mine, next, reading) : null,
        measuredMine: Number.isFinite(reading?.hourly) && reading.hourly >= 0,
        productionBonus,
        globalProduction,
        requiredLevels,
        requirementsText: detail?.requirementsText || '',
        requirementsKnown: !!(mine || requirements[id] || detail?.requirementsText),
        unavailable: !!detail?.unavailable,
        inProgress: (window.config.inprog?.[timerKey] || 0) > Date.now()
      });
    }
    return result;
  }

  window.uipp_upgradePlanner = {
    resources, day, number, duration, snapshot, trackAmount, project, availability, queueTimings, queueSlot, startEstimate,
    simulate, timeline, readLevels, observe, candidates, productionGain, goalIds, maxGoalLevel, knownLevel,
    goalPath, defenseOptions, blocked, energyShortfall, compareProduction
  };
})();
