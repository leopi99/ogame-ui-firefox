var fn = function () {
  'use strict';

  const planner = window.uipp_upgradePlanner;
  const t = (key, args) => window._translate('PLAN_' + key, args && { ...args, noBold: true });
  const resourceName = resource => window._translate('UNIT_' + resource.toUpperCase());
  const quantity = value => Math.round(value).toLocaleString(window._getUippLanguage());
  const time = seconds => window._time(Math.ceil(seconds));
  const unknown = '—';
  let updateOpenPlanner;
  document.addEventListener('uipp-queue-timings', () => updateOpenPlanner?.());

  function date (seconds, now) {
    const when = new Date(now + Math.ceil(seconds) * 1000);
    if (!Number.isFinite(when.getTime())) return time(seconds);
    return when.toLocaleString(window._getUippLanguage(), {
      year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  }

  function blockers (result) {
    return result.blockers.map(({ resource, reason }) => t(reason, { resource: resourceName(resource) })).join(' · ');
  }

  function ready (result, now) {
    if (!Number.isFinite(result.seconds)) return blockers(result);
    if (result.seconds === 0) return t('READY_NOW');
    const args = { date: date(result.seconds, now), time: time(result.seconds) };
    if (!result.limiting) return t('READY_ON', args);
    return t('READY_AT', { ...args, resource: resourceName(result.limiting) });
  }

  function slotText (slot, now) {
    if (slot.status === 'busy') return t('SLOT_BUSY', { date: date(slot.seconds, now) });
    if (slot.status === 'idle') return t('SLOT_IDLE', { date: date((slot.seenAt - now) / 1000, now) });
    return t('SLOT_UNKNOWN');
  }

  function startText (seconds, slotKnown, now) {
    return t(slotKnown ? 'START_AT' : 'START_IF_FREE', {
      date: seconds === 0 ? t('NOW') : date(seconds, now)
    });
  }

  function timingLines (estimate, slot, now) {
    const lines = [ready(estimate.ready, now), slotText(slot, now)];
    if (Number.isFinite(estimate.seconds)) {
      lines.push(startText(estimate.seconds, slot.status !== 'unknown', now));
    } else if (Number.isFinite(estimate.ready.seconds)) {
      lines.push(t('START_BLOCKED', { reason: blockers(estimate.atSlot) }));
    }
    return lines;
  }

  function finish (seconds, now) {
    return Number.isFinite(seconds) ? t('FINISH_AT', { date: date(seconds, now) }) : t('DURATION_UNKNOWN');
  }

  function label (plan) {
    const code = { 1: 'METAL_MINE', 2: 'CRYSTAL_MINE', 3: 'DEUTERIUM_MINE', 122: 'PLASMA', 124: 'ASTRO' }[plan.id];
    return (code ? t(code) : plan.name) + ' ' + plan.next;
  }

  function element (tag, text, attributes) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    for (const [name, value] of Object.entries(attributes || {})) node.setAttribute(name, value);
    return node;
  }

  function table (headers) {
    const grid = element('table', undefined, { class: 'uipp-table bordered' });
    const row = grid.createTHead().insertRow();
    for (const header of headers) row.append(element('th', t(header), { scope: 'col' }));
    return { grid, body: grid.createTBody() };
  }

  function control (parent, title, input) {
    const text = t(title);
    const labelNode = element('label', text);
    labelNode.className = 'uipp-plan-control';
    input.setAttribute('aria-label', text);
    labelNode.append(input);
    parent.append(labelNode);
    return labelNode;
  }

  function option (select, value, text) {
    select.append(element('option', text, { value }));
  }

  function energyShortfall (plan) {
    return plan.energy !== null && plan.energy > 0 && plan.energyBalance !== null && plan.energy > plan.energyBalance;
  }

  function blocked (plan) {
    return plan.unavailable || plan.requiredLevels.some(required => required.current !== null && required.current < required.level);
  }

  function candidateStats (planet, plan, balances, slot, worth, planets, lifeformBonus) {
    const estimate = planner.startEstimate(balances, plan.costs, slot.seconds);
    const start = blocked(plan) || plan.inProgress ? Infinity : estimate.seconds;
    const end = plan.duration === null ? Infinity : start + plan.duration;
    const price = planner.resources.reduce((sum, resource) => sum + plan.costs[resource] * worth[resource], 0);
    const gain = planner.productionGain(planet, plan, planets, lifeformBonus);
    const gainWorth = gain ? planner.resources.reduce((sum, resource) => sum + gain.totals[resource] * worth[resource], 0) : 0;
    const payback = gainWorth > 0 && price >= 0 && !gain.partial ? price / gainWorth : Infinity;
    const extraSeconds = gain && Number.isFinite(end) ? Math.max(0, 7 * planner.day - end) : null;
    return {
      planet, plan, estimate, slot, start, payback, gain, extraSeconds,
      extraWorth: extraSeconds === null || gain.partial ? -Infinity : extraSeconds * gainWorth
    };
  }

  function productionLabel (gain, seconds) {
    if (!gain || seconds === null) return unknown;
    const parts = planner.resources.filter(resource => gain.totals[resource] > 0)
      .map(resource => '+' + quantity(gain.totals[resource] * seconds) + ' ' + resourceName(resource));
    return (parts.join(' · ') || '0') + (gain.partial ? ' · ' + t('PARTIAL_OUTPUT') : '');
  }

  function addComparison (section, planets, getSlot) {
    section.append(element('h4', t('COMPARE')));
    const sort = element('select');
    option(sort, 'start', t('ORDER_READY'));
    option(sort, 'payback', t('ORDER_PAYBACK'));
    option(sort, 'extraWorth', t('ORDER_WEEK'));
    control(section, 'ORDER', sort);
    const lifeformBonus = element('input', undefined, { type: 'number', min: '0', step: 'any', value: '0' });
    if (planets.some(planet => planet.plans.some(plan => plan.id >= 11200 && plan.globalProduction))) {
      control(section, 'LIFEFORM_BONUS', lifeformBonus);
    }
    const { grid, body } = table(['UPGRADE', 'COST', 'TIMING', 'PER_DAY', 'ENERGY', 'PAYBACK', 'WEEK']);
    section.append(grid);

    const worth = window.uipp_getResourcesWorth();
    function renderRows () {
      const now = Date.now();
      const rows = planets.flatMap(planet => {
        const balances = planner.snapshot(planet.resources, now, planet.isCurrent);
        return planet.plans.filter(plan => plan.mine || plan.productionBonus)
          .map(plan => candidateStats(planet, plan, balances, getSlot(planet, plan, now), worth, planets,
            Math.max(0, lifeformBonus.valueAsNumber || 0)));
      });
      body.replaceChildren();
      if (!rows.length) {
        const cell = body.insertRow().insertCell();
        cell.colSpan = 7;
        cell.textContent = t('NO_MINES');
        return;
      }

      const score = row => sort.value === 'extraWorth' ? -row.extraWorth : row[sort.value];
      rows.sort((a, b) => score(a) - score(b) || a.start - b.start);
      for (const { planet, plan, estimate, slot, payback, gain, extraSeconds } of rows) {
        const row = body.insertRow();
        const cost = planner.resources.map(resource => quantity(plan.costs[resource])).join(' / ');
        row.insertCell().textContent = planet.name + ' · ' + label(plan);
        if (plan.globalProduction) row.cells[0].append(element('div', t('EMPIRE_OUTPUT')));
        row.insertCell().textContent = (plan.estimatedCost ? '≈ ' : '') + cost;
        const timing = row.insertCell();
        if (plan.inProgress || blocked(plan)) {
          timing.textContent = t(plan.inProgress ? 'IN_PROGRESS' : 'CHECK_REQUIREMENTS');
        } else {
          for (const line of timingLines(estimate, slot, now)) timing.append(element('div', line));
        }
        const values = [
          productionLabel(gain, planner.day),
          plan.energy === null || plan.energyBalance === null ? unknown :
            (plan.energy > 0 ? '+' : '') + quantity(plan.energy) +
            (plan.energyBalance < 0 || energyShortfall(plan) ? ' · ' + t('ENERGY_SHORT') : ''),
          Number.isFinite(payback) ? time(payback) : unknown,
          productionLabel(gain, extraSeconds)
        ];
        for (const value of values) row.insertCell().textContent = value;
      }
    }
    sort.addEventListener('change', renderRows);
    lifeformBonus.addEventListener('input', renderRows);
    renderRows();
    section.append(element('p', t('COMPARISON_NOTE')));
    return renderRows;
  }

  function addRoutes (section, planets, getSlot) {
    section.append(element('h4', t('ROUTES')));
    const controls = element('div', undefined, { class: 'uipp-plan-controls' });
    section.append(controls);
    const planetSelect = element('select');
    const goalSelect = element('select');
    const mineSelect = element('select');
    const goalHours = element('input', undefined, { type: 'number', min: '0', step: 'any' });
    const mineHours = element('input', undefined, { type: 'number', min: '0', step: 'any' });
    control(controls, 'PLANET', planetSelect);
    control(controls, 'GOAL', goalSelect);
    control(controls, 'FIRST_MINE', mineSelect);
    const goalTimeField = control(controls, 'GOAL_HOURS', goalHours);
    const mineTimeField = control(controls, 'MINE_HOURS', mineHours);
    const output = element('div', undefined, { 'aria-live': 'polite' });
    section.append(output);

    for (const [index, planet] of planets.entries()) option(planetSelect, index, planet.name);

    function selectedPlanet () {
      return planets[Number(planetSelect.value)];
    }

    function updateGoals () {
      goalSelect.replaceChildren();
      const planet = selectedPlanet();
      for (const [index, plan] of planet.plans.entries()) option(goalSelect, index, label(plan));
      updateMines();
    }

    function updateMines () {
      const planet = selectedPlanet();
      mineSelect.replaceChildren();
      option(mineSelect, '', t('SELECT_MINE'));
      for (const [index, plan] of planet.plans.entries()) {
        if (index !== Number(goalSelect.value) && plan.mine) option(mineSelect, index, label(plan));
      }
      if (mineSelect.options.length > 1) mineSelect.selectedIndex = 1;
      goalHours.value = '';
      updateInputs();
    }

    function updateInputs () {
      mineHours.value = '';
      renderRoutes();
    }

    function durationFor (plan, input) {
      return plan.duration ?? (input.validity.valid && input.valueAsNumber > 0 ? input.valueAsNumber * 3600 : null);
    }

    function writeRoute (body, title, balances, steps, now) {
      const row = body.insertRow();
      row.insertCell().textContent = t(title);
      const stopped = steps.find(step => blocked(step) || step.inProgress);
      const resourcesCell = row.insertCell();
      const slotCell = row.insertCell();
      const startCell = row.insertCell();
      const finishCell = row.insertCell();
      if (stopped) {
        resourcesCell.textContent = label(stopped) + ' · ' + t(stopped.inProgress ? 'IN_PROGRESS' : 'CHECK_REQUIREMENTS');
        return null;
      }

      const result = planner.simulate(balances, steps);
      const step = steps[result.index];
      if (result.index !== steps.length - 1) {
        resourcesCell.textContent = label(step) + ' · ' +
          (Number.isFinite(result.start) ? t('DURATION_UNKNOWN') : blockers(result));
        return null;
      }

      resourcesCell.textContent = ready({ ...result.ready, seconds: result.ready.seconds + result.elapsed }, now);
      slotCell.textContent = slotText(step.slot, now);
      if (!Number.isFinite(result.start)) {
        if (Number.isFinite(result.ready.seconds)) startCell.textContent = blockers(result);
        return null;
      }
      const slotsKnown = steps.every(item => item.slot.status !== 'unknown');
      startCell.textContent = startText(result.start, slotsKnown, now);
      finishCell.textContent = finish(result.finish, now);
      return result;
    }

    function renderRoutes () {
      output.replaceChildren();
      const planet = selectedPlanet();
      const goal = goalSelect.value === '' ? null : planet.plans[Number(goalSelect.value)];
      const mine = mineSelect.value === '' ? null : planet.plans[Number(mineSelect.value)];
      goalTimeField.hidden = !goal || goal.duration !== null;
      mineTimeField.hidden = !mine || mine.duration !== null;
      if (!goal) return;

      if (goal.requiredLevels.length) {
        const list = element('ul', undefined, { class: 'uipp-plan-requirements' });
        for (const required of goal.requiredLevels) {
          list.append(element('li', t('REQUIREMENT', {
            name: t('REQ_' + required.id), level: required.level,
            current: required.current ?? t('UNVERIFIED')
          })));
        }
        output.append(element('p', t('REQUIREMENTS')), list);
      }
      if (goal.requirementsText) output.append(element('p', goal.requirementsText));
      else if (!goal.requirementsKnown) output.append(element('p', t('REQUIREMENTS_UNVERIFIED')));
      if (goal.requiredEnergy > 0) output.append(element('p', t('REQUIRED_ENERGY', { amount: quantity(goal.requiredEnergy) })));

      const now = Date.now();
      const balances = planner.snapshot(planet.resources, now, planet.isCurrent);
      const goalStep = { ...goal, duration: durationFor(goal, goalHours), slot: getSlot(planet, goal, now) };
      const { grid, body } = table(['ROUTE', 'GOAL_START', 'GOAL_SLOT', 'GOAL_LAUNCH', 'GOAL_FINISH']);
      output.append(grid);
      const direct = writeRoute(body, 'SAVE', balances, [goalStep], now);
      if (!mine) return;
      if (mine.gain === null || energyShortfall(mine)) {
        output.append(element('p', t(mine.gain === null ? 'GAIN_UNKNOWN' : 'ENERGY_SHORT_ROUTE')));
        return;
      }

      const improved = writeRoute(body, 'UPGRADE_FIRST', balances, [
        { ...mine, duration: durationFor(mine, mineHours), slot: getSlot(planet, mine, now) }, goalStep
      ], now);
      if (direct && improved) {
        const delta = Math.round(improved.start - direct.start);
        const difference = delta === 0 ? t('SAME_START') :
          t(delta < 0 ? 'EARLIER' : 'LATER', { time: time(Math.abs(delta)) });
        output.append(element('p', difference));
      }
    }

    planetSelect.addEventListener('change', updateGoals);
    goalSelect.addEventListener('change', updateMines);
    mineSelect.addEventListener('change', updateInputs);
    goalHours.addEventListener('input', renderRoutes);
    mineHours.addEventListener('input', renderRoutes);
    updateGoals();
    return renderRoutes;
  }

  function render (myPlanets) {
    const current = window._getCurrentPlanetCoordinates().join(':');
    const isMoon = document.querySelector('meta[name=ogame-planet-type][content=moon]');
    const currentId = document.querySelector('meta[name=ogame-planet-id]')?.content;
    const planets = myPlanets.map(planet => {
      const coords = planet.coords.join(':');
      const isCurrent = !isMoon && coords === current;
      return {
        ...planet,
        id: isCurrent && currentId ? currentId : (planet.href?.match(/[?&]cp=(\d+)(?:[&#]|$)/)?.[1] || null),
        name: (planet.name ? planet.name + ' ' : '') + '[' + coords + ']',
        resources: planet.resources,
        isCurrent,
        plans: planner.candidates(planet)
      };
    });
    const section = element('section', undefined, { class: 'uipp-upgrade-planner' });
    section.append(element('h3', t('TITLE')));
    updateOpenPlanner = null;
    if (!planets.length) {
      section.append(element('p', t('NO_DATA')));
      return section;
    }

    let timings = planner.queueTimings();
    const getSlot = (planet, plan, now) => planner.queueSlot(timings, plan.id, planet.id, now);
    const updateComparison = addComparison(section, planets, getSlot);
    const withGoals = planets.filter(planet => planet.plans.length);
    const updateRoutes = withGoals.length ? addRoutes(section, withGoals, getSlot) : null;
    updateOpenPlanner = () => {
      if (!section.isConnected) return;
      timings = planner.queueTimings();
      updateComparison();
      updateRoutes?.();
    };
    section.append(element('p', t('ASSUMPTIONS')));
    return section;
  }

  window.uipp_upgradePlannerView = { render, ready, finish, timingLines };
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
