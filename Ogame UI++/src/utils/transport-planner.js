var fn = function () {
  'use strict';

  const planner = window.uipp_upgradePlanner;
  const resources = planner.resources;
  const cargoCapacity = 25000;
  const largeCargoSpeed = 7500;
  const largeCargoFuel = 50;
  const mapResources = read => Object.fromEntries(resources.map(resource => [resource, read(resource)]));

  function sources (planets, target) {
    const listed = new Set([...document.querySelectorAll('#planetList .planetlink .planet-koords')]
      .map(node => node.textContent.trim()));
    return Object.entries(planets).filter(([key, planet]) =>
      listed.has(key) && !planet.isMoon && Array.isArray(planet.coords) &&
      (target.isMoon || planet.coords.join(':') !== target.coords.join(':'))
    ).map(([, planet]) => planet);
  }

  function availableStock (saved, reserve, now) {
    const projected = planner.snapshot(saved, now, false);
    return mapResources(resource => {
      const observed = planner.number(saved[resource]?.now) ?? 0;
      const available = Math.min(observed, projected[resource].now ?? observed);
      return Math.max(0, Math.floor(available) - reserve[resource]);
    });
  }

  function flight (origin, target, universe, combustion) {
    // When the map geometry is unknown, take the direct route as a conservative estimate.
    const samePosition = origin.join(':') === target.coords.join(':');
    const distance = samePosition ? 5 : window.uipp_getDistance(origin, target.coords, {
      ...universe,
      donutGalaxy: universe.galaxies ? universe.donutGalaxy : 0,
      donutSystem: universe.systems ? universe.donutSystem : 0
    });
    const speed = largeCargoSpeed * (1 + 0.1 * combustion);
    const seconds = Math.round(window.uipp_getFlightTime(speed, distance, universe));
    if (!Number.isFinite(seconds) || seconds <= 0) return null;

    // At 100% speed with one ship type, the flight formula reduces the fuel term to (1 + 1)^2.
    const factor = planner.number(universe.globalDeuteriumSaveFactor);
    const fuelPerCargo = Math.ceil(largeCargoFuel * distance / 35000 * 4 * (factor > 0 ? factor : 1));
    return { seconds, fuelPerCargo };
  }

  function shipment (wanted, stock, fuelPerCargo, priority) {
    const capacity = cargoCapacity - fuelPerCargo;
    if (!(capacity > 1)) return null;
    const load = mapResources(() => 0);
    let total = 0;
    const cargoCount = quantity => quantity > 0 ? Math.ceil((quantity + 1) / capacity) : 0;
    const fuelCost = quantity => quantity > 0 ? 1 + cargoCount(quantity) * fuelPerCargo : 0;

    for (const resource of priority) {
      let minimum = 0;
      let maximum = Math.min(wanted[resource], stock[resource]);
      while (minimum < maximum) {
        const amount = minimum + Math.ceil((maximum - minimum) / 2);
        const deut = resource === 'deuterium' ? amount : load.deuterium;
        if (deut + fuelCost(total + amount) <= stock.deuterium) minimum = amount;
        else maximum = amount - 1;
      }
      total += minimum;
      load[resource] = minimum;
    }

    return total ? { load, cargo: cargoCount(total), fuel: fuelCost(total) } : null;
  }

  function option ({ source, trip }, { balances, costs, earliest, now, reserve }) {
    const arrival = planner.project(balances, trip.seconds);
    const delay = Math.max(0, earliest - trip.seconds);
    const localAtStart = planner.project(arrival, delay);
    if (resources.some(resource => costs[resource] > 0 && localAtStart[resource].now === null)) return null;

    const wanted = mapResources(resource => {
      if (costs[resource] === 0) return 0;
      const { now: amount, max, prod } = arrival[resource];
      // Include depletion between unloading and the scheduled start, even if the balance would hit zero.
      const atStart = prod < 0 ? amount + prod * delay :
        max !== null && costs[resource] > max ? amount : localAtStart[resource].now;
      return Math.max(0, Math.ceil(costs[resource] - atStart));
    });
    const stock = availableStock(source.resources, reserve, now);
    if (resources.some(resource => !Number.isSafeInteger(wanted[resource]) || !Number.isSafeInteger(stock[resource]))) return null;
    const waiting = resource => {
      if (!wanted[resource]) return 0;
      const rate = arrival[resource].prod;
      return rate > 0 ? wanted[resource] / rate : Infinity;
    };
    const priority = [...resources].sort((a, b) => waiting(b) - waiting(a));
    const delivery = shipment(wanted, stock, trip.fuelPerCargo, priority);
    if (!delivery) return null;

    for (const resource of resources) {
      if (delivery.load[resource]) arrival[resource].now += delivery.load[resource];
    }
    const start = trip.seconds + planner.startEstimate(arrival, costs, delay).seconds;
    if (!Number.isFinite(start)) return null;
    return { source, seenAt: planner.number(source.resources.lastUpdate), start, outbound: trip.seconds, ...delivery };
  }

  function compare ({ sources, target, balances, costs, earliest, localStart, now, reserve }) {
    const settings = window.config;
    const universe = { ...settings.universe, ...settings.nearbyIdleApi?.server?.data };
    // Prefer the peaceful fleet speed supplied by the current page.
    const peacefulSpeed = planner.number(settings.universe?.speedFleet);
    if (peacefulSpeed > 0) universe.speedFleet = peacefulSpeed;
    const combustion = planner.number(settings.combustionDrive);
    if (combustion === null) return { status: 'DRIVE' };
    if (combustion < 6) return { status: 'UNLOCK' };
    if (!(planner.number(universe.speedFleet) > 0)) return { status: 'SPEED' };
    const recorded = sources.filter(source => planner.number(source.resources?.lastUpdate) > 0);
    if (!recorded.length) return { status: 'STOCK' };
    const trips = recorded.map(source => ({ source, trip: flight(source.coords, target, universe, combustion) }))
      .filter(({ trip }) => trip);
    if (!trips.length) return { status: 'SPEED' };
    const possible = trips.filter(({ trip }) => trip.seconds < localStart);
    if (!possible.length) return { status: 'WAIT' };

    const options = possible.map(route => option(route, { balances, costs, earliest, now, reserve }))
      .filter(Boolean).sort((a, b) => a.start - b.start || a.outbound - b.outbound || a.fuel - b.fuel);
    return options.length ? { status: 'FOUND', option: options[0] } : { status: 'NONE' };
  }

  window.uipp_transportPlanner = { sources, compare };
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
