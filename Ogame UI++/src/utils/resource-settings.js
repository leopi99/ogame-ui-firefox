(() => {
  'use strict';

  const resources = ['metal', 'crystal', 'deuterium'];
  const mineIds = { 1: 'metal', 2: 'crystal', 3: 'deuterium' };
  const maxAge = 24 * 60 * 60 * 1000;
  let captured;

  function integer (text) {
    const value = text?.trim().replace('−', '-');
    if (!/^[+-]?(?:\d+|\d{1,3}(?:[.,\s'’]\d{3})+)$/.test(value || '')) return null;
    const number = Number(value.replace(/[.,\s'’]/g, ''));
    return Number.isSafeInteger(number) ? number : null;
  }

  function contribution (cell, decimal) {
    const shown = cell?.textContent.trim().replace('−', '-');
    const precise = cell?.querySelector('[data-tooltip-title]')?.getAttribute('data-tooltip-title')?.trim().replace('−', '-');
    let amount = integer(shown);
    if (precise && precise !== shown) {
      // The tooltip retains decimals and the full number when the cell is abbreviated.
      const suffix = amount !== null && precise.startsWith(shown) ? precise.slice(shown.length) : '';
      const separator = /^[.,]\d+$/.test(suffix) ? suffix[0] : decimal;
      const parts = precise.split(separator);
      const whole = integer(parts[0]);
      if (parts.length === 2 && whole !== null && /^\d+$/.test(parts[1])) {
        amount = whole + (parts[0].startsWith('-') ? -1 : 1) * Number('0.' + parts[1]);
      } else {
        amount = integer(precise) ?? amount;
      }
    }
    // OGame displays consumption as an unsigned number with the overmark class.
    return amount > 0 && cell.classList.contains('overmark') ? -amount : amount;
  }

  function read (table, seenAt) {
    const totals = table.querySelector('.summaryHourly');
    if (!totals) return null;
    const gameLanguage = document.querySelector('meta[name=ogame-language]')?.content || document.documentElement.lang;
    const locale = /^[a-z]{2}(?:-[a-z]{2})?$/i.test(gameLanguage) ? gameLanguage : 'en';
    const decimal = new Intl.NumberFormat(locale).formatToParts(1.5).find(part => part.type === 'decimal').value;
    const cell = (row, key) => row.querySelector('[data-resourceidx="' + key + '"]');
    const hourly = Object.fromEntries(resources.map(key => [key, contribution(cell(totals, key), decimal)]));
    const energyCell = cell(totals, 'energy');
    const energyText = energyCell?.querySelector('[data-tooltip-title]')?.getAttribute('data-tooltip-title') ||
      energyCell?.textContent || '';
    const [balance, generated, extra] = energyText.split('/');
    const net = extra === undefined ? integer(balance) : null;
    const supply = extra === undefined ? integer(generated) : null;
    if (resources.some(key => hourly[key] === null) || net === null) return null;
    const energy = {
      balance: net,
      generated: supply !== null && supply >= Math.max(0, net) ? supply : null
    };
    const rawFactor = table.querySelector('#factor')?.textContent.match(/(\d{1,3}(?:[.,]\d+)?)\s*%/);
    const factor = rawFactor ? Number(rawFactor[1].replace(',', '.')) : null;
    const rows = [];
    const mines = {};
    const energySources = {};
    for (const row of table.rows) {
      if (row === totals) break;
      const label = row.querySelector('td.label')?.textContent.trim();
      const id = [...row.classList].find(name => /^\d+$/.test(name));
      const base = !id && row.querySelector('td.textRight');
      if (!label || (!id && !base)) continue;
      const values = Object.fromEntries([...resources, 'energy'].map((key, index) =>
        [key, contribution(cell(row, key) || (base ? row.cells[index + 1] : null), decimal)]));
      if (Object.values(values).some(value => value === null)) continue;
      rows.push({ label, values });
      if (id === '4' || id === '212') {
        const quantity = integer(label.match(/\([^()\d]*([\d.,\s]+)\)\s*$/)?.[1]);
        const operation = row.querySelector('select');
        const selected = operation?.querySelector('option[selected]');
        energySources[id] = { quantity, output: values.energy, operation: integer(selected?.value ?? operation?.value) };
      }
      if (mineIds[id]) {
        const resource = mineIds[id];
        const level = integer(label.match(/\([^()\d]*(\d+)\)\s*$/)?.[1]);
        mines[resource] = { level, hourly: values[resource], energy: values.energy };
      }
    }
    return { seenAt, hourly, energy, factor: factor !== null && factor <= 100 ? factor : null, rows, mines, energySources };
  }

  function capture () {
    const table = document.querySelector('table.listOfResourceSettingsPerPlanet');
    if (!table || document.querySelector('meta[name=ogame-planet-type][content=moon]')) return false;
    const key = '[' + window._getCurrentPlanetCoordinates().join(':') + ']';
    const planet = window.config.my.planets[key];
    if (!planet) return false;
    const settings = read(table, Date.now());
    if (!settings) return false;
    planet.productionSettings = captured = settings;
    const levels = (planet.planningLevels ||= {});
    for (const [id, resource] of Object.entries(mineIds)) {
      const level = settings.mines[resource]?.level;
      if (Number.isInteger(level)) levels[id] = level;
    }
    const solarLevel = settings.energySources[4]?.quantity;
    if (Number.isSafeInteger(solarLevel)) levels[4] = solarLevel;
    window._saveConfig();
    return true;
  }

  function forEstimate (planet, observed = planet?.resources, now = Date.now()) {
    const settings = planet?.productionSettings;
    if (!settings || !Number.isFinite(settings.seenAt) || settings.seenAt > now ||
        now - settings.seenAt > maxAge || !Number.isFinite(settings.energy?.balance)) return null;

    // A newer reading from the resource bar can invalidate the saved operating conditions.
    const hasEnergy = Number.isFinite(observed?.energy);
    if (hasEnergy && observed.energy !== settings.energy.balance) return null;
    let confirmed = hasEnergy || settings === captured;
    for (const resource of resources) {
      const rate = observed?.[resource]?.prod;
      const hourly = settings.hourly?.[resource];
      if (!Number.isFinite(hourly)) return null;
      if (!Number.isFinite(rate)) continue;
      if (Math.abs(rate * 3600 - hourly) > 1) return null;
      confirmed = true;
    }
    return confirmed ? settings : null;
  }

  window.uipp_resourceSettings = { capture, forEstimate };
})();
