var fn = function () {
  'use strict';

  const resources = ['metal', 'crystal', 'deuterium'];
  const amounts = read => Object.fromEntries(resources.map(resource => [resource, read(resource)]));
  const zero = () => amounts(() => 0);

  function summarizePlanets (planets, savedPlanets, now) {
    const stats = { prod: zero(), level: zero(), current: zero(), planetCount: planets.length };
    const fullIn = amounts(() => []);
    const rows = planets.map(planet => {
      const { resources: recorded } = planet;
      const elapsed = (now - recorded.lastUpdate) / 1000;
      const current = amounts(resource => {
        const { now: balance, max, prod } = recorded[resource];
        return balance > max ? balance : Math.min(max, Math.round(balance + prod * elapsed));
      });
      const moonResources = savedPlanets[planet.moon]?.resources;
      const moon = amounts(resource => moonResources?.[resource]?.now || 0);

      for (const resource of resources) {
        const { max, prod, level } = recorded[resource];
        const remaining = max - current[resource];
        const time = remaining > 0 ? (prod > 0 ? remaining / prod : Infinity) : 0;
        fullIn[resource].push({ planet, time });
        stats.prod[resource] += prod;
        stats.level[resource] += level || 0;
        stats.current[resource] += current[resource] + moon[resource];
      }
      return { planet, current, moon };
    });
    return { stats, fullIn, rows };
  }

  function simulatedConstruction (selected, worth, productionWorth) {
    const total = zero();
    for (const construction of selected) {
      if (construction.inprog) continue;
      const costs = construction.astroCost || construction.totalCost;
      resources.forEach((resource, index) => { total[resource] += costs[index]; });
    }

    return {
      costs: resources.map(resource => total[resource]),
      seconds: resources.reduce((sum, resource) => sum + total[resource] * worth[resource], 0) / productionWorth
    };
  }

  window.uipp_statsModel = { summarizePlanets, simulatedConstruction };
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
