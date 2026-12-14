var fn = function () {
  'use strict';

  // Housing and food-production factors from Gameforge's LFMaster_Global.xlsx.
  const factors = {
    111: { housing: 1.21, food: 1.14 },
    121: { housing: 1.216, food: 1.14 },
    131: { housing: 1.205, food: 1.12 },
    141: { housing: 1.21, food: 1.14 }
  };

  function amount (value) {
    if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : null;
  }

  function displayedAmount (value) {
    const text = value?.trim();
    if (!text || !/^\d+(?:[.,\s'’]\d{3})*$/.test(text)) return null;
    return amount(text.replace(/[^\d]/g, ''));
  }

  function requirement (detail, technologyId) {
    if (!factors[Math.floor(technologyId / 100)]) return null;
    const entry = detail?.querySelector('.required_population, .costs .resource.population');
    if (!entry) return null;
    const value = entry.matches('[data-value]') ? entry :
      (entry.querySelector('[data-value]') ?? entry.querySelector('.value, span'));
    const required = amount(value?.dataset.value) ?? displayedAmount(value?.textContent || entry.textContent);
    return required === 0 ? null : { required };
  }

  function population () {
    const resources = window.uipp_readResourceBar();
    const data = resources?.population;
    let current = amount(data?.amount) ?? amount(document.getElementById('resources_population')?.dataset.raw);
    let housing = amount(data?.storage);
    let food = amount(data?.capableToFeed) ?? amount(resources?.food?.capableToFeed);
    if (current === null || housing === null || food === null) {
      const tooltip = document.createElement('template');
      const title = data?.tooltip || document.getElementById('population_box')?.getAttribute('title') || '';
      tooltip.setHTML(title.slice(title.indexOf('|') + 1));
      const rows = tooltip.content.querySelectorAll('table tr');
      if (rows.length === 8) {
        const rowAmount = index => displayedAmount(rows[index].querySelector('td')?.textContent);
        current ??= rowAmount(0);
        housing ??= rowAmount(3);
        food ??= rowAmount(4);
      }
    }
    return {
      current, housing, food,
      rate: amount(data?.growthRate),
      hungry: amount(data?.needFood) > 0
    };
  }

  function targetLevel (current, capacity, required, factor) {
    if (!Number.isSafeInteger(current) || current < 1 || !(capacity > 0)) return null;
    // Scale the planet's observed capacity, keeping its other buildings and bonuses fixed.
    let added = 1;
    while (Math.floor(capacity * (1 + added / current) * factor ** added) < required) added++;
    return current + added;
  }

  function recommend (id, capacity, required, factor) {
    const tile = document.querySelector('.technology[data-technology="' + id + '"]');
    const current = amount(tile?.querySelector('.level')?.dataset.value);
    return {
      name: tile?.getAttribute('aria-label')?.trim() || null,
      current,
      level: targetLevel(current, capacity, required, factor)
    };
  }

  function estimate (requirement, technologyId, now, track) {
    const { required } = requirement;
    const { current, housing, food, rate, hungry } = population();
    const maximum = housing === null || food === null ? null : Math.min(housing, food);
    const observedRate = !hungry && maximum !== null ? rate : null;
    const projected = track ? track(current, maximum, observedRate, now) : current;
    const actual = projected === null ? null : Math.floor(projected);
    const missing = required === null || actual === null ? null : Math.max(0, required - actual);
    const family = Math.floor(technologyId / 100);
    const needsHousing = required !== null && housing !== null && housing < required;
    const needsFood = required !== null && food !== null && food < required;
    const recommendations = [];
    if (needsHousing && factors[family]) {
      recommendations.push({ type: 'housing', ...recommend(family * 100 + 1, housing, required, factors[family].housing) });
    }
    if (needsFood && factors[family]) {
      recommendations.push({ type: 'food', ...recommend(family * 100 + 2, food, required, factors[family].food) });
    }
    let seconds = Infinity;
    if (missing === 0) seconds = 0;
    if (missing > 0 && maximum !== null && maximum >= required && rate > 0 && !hungry) {
      seconds = (required - projected) / rate;
    }
    return { required, actual, missing, housing, food, maximum, needsHousing, needsFood, recommendations, seconds };
  }

  window.uipp_lifeformPopulation = { requirement, estimate };
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
