(() => {
  'use strict';

  const planner = window.uipp_upgradePlanner;
  const cost = (metal, crystal, deuterium) => ({ metal, crystal, deuterium });

  function solarPlant (planet, reading) {
    const level = reading?.quantity;
    const known = planner.knownLevel(planet, 4);
    if (!Number.isSafeInteger(level) || level < 0 || (known !== null && known !== level) || reading.operation === 0) return null;
    const detail = planet.planningUpgrades?.[4];
    const observed = detail?.level === level + 1 ? detail : null;
    const energy = level === 0 ? Math.floor(22 * (reading.operation ?? 100) / 100) :
      Math.round(reading.output * (1.1 * (level + 1) / level - 1));
    const factor = 1.5 ** level;
    const costs = observed?.costs || cost(Math.floor(75 * factor), Math.floor(30 * factor), 0);
    if (!(energy > 0) || !planner.resources.every(key => Number.isSafeInteger(costs[key]) && costs[key] >= 0)) return null;
    return { id: 4, level: level + 1, energy, costs, duration: observed?.duration ?? null,
      locked: observed?.unavailable ?? null, approximateCost: !observed };
  }

  function satellites (planet, reading, deficit) {
    const observed = planet.planningSatellite;
    const measured = reading?.quantity > 0 ? reading.output / reading.quantity : null;
    const perUnit = measured ?? observed?.output;
    if (!(perUnit > 0) || reading?.operation === 0) return null;
    const count = Math.ceil(deficit / perUnit);
    const unitCosts = observed?.costs || cost(0, 2000, 500);
    const costs = cost(unitCosts.metal * count, unitCosts.crystal * count, unitCosts.deuterium * count);
    if (!planner.resources.every(key => Number.isSafeInteger(costs[key]) && costs[key] >= 0)) return null;
    return { id: 212, count, energy: perUnit * count, costs,
      duration: observed?.duration == null ? null : observed.duration * count,
      locked: observed?.locked ?? null, approximateCost: !observed };
  }

  function productionAfter (settings, additional) {
    const { generated, balance } = settings.energy;
    const demand = generated - balance;
    const factor = settings.factor / 100;
    if (!Number.isFinite(generated) || !(demand > 0) || !(factor > 0) ||
        Math.abs(Math.min(1, generated / demand) - factor) > 0.02) return null;
    const projected = Math.min(1, (generated + additional) / demand);
    return Object.fromEntries(planner.resources.map(resource => {
      const mine = settings.mines?.[resource]?.hourly;
      return [resource, Number.isFinite(mine) ?
        settings.hourly[resource] + mine * (Math.max(projected, factor) / factor - 1) : null];
    }));
  }

  function compare (planet, settings) {
    const balance = settings.energy.balance;
    if (balance >= 0) return [];
    return [
      solarPlant(planet, settings.energySources?.[4]),
      satellites(planet, settings.energySources?.[212], -balance)
    ].filter(Boolean).map(option => ({
      ...option, balance: balance + option.energy, production: productionAfter(settings, option.energy)
    }));
  }

  window.uipp_energyPlanner = { compare };
})();
