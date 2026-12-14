var fn = function () {
  'use strict';

  const planner = window.uipp_upgradePlanner;
  const t = (key, args) => window._translate('PLAN_' + key, args && { ...args, noBold: true });
  const resourceName = resource => window._translate('UNIT_' + resource.toUpperCase());
  const quantity = value => Math.round(value).toLocaleString(window._getUippLanguage());
  const time = seconds => window._time(Math.ceil(seconds));
  const unknown = '—';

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
    return t('READY_AT', {
      date: date(result.seconds, now),
      time: time(result.seconds),
      resource: resourceName(result.limiting)
    });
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

  function candidateStats (planet, plan, now, worth) {
    const result = planner.availability(planet.balances, plan.costs);
    const start = blocked(plan) || plan.inProgress ? Infinity : result.seconds;
    const end = plan.duration === null ? Infinity : start + plan.duration;
    const price = planner.resources.reduce((sum, resource) => sum + plan.costs[resource] * worth[resource], 0);
    const gainWorth = plan.gain * worth[plan.mine];
    const payback = gainWorth > 0 && price >= 0 ? price / gainWorth : Infinity;
    const extra = Number.isFinite(end) && plan.gain !== null && !energyShortfall(plan) ?
      plan.gain * Math.max(0, 7 * planner.day - end) : null;
    return {
      planet, plan, result, start, payback, extra,
      extraWorth: extra === null || !Number.isFinite(worth[plan.mine]) ? -Infinity : extra * worth[plan.mine]
    };
  }

  function addComparison (section, planets, now) {
    section.append(element('h4', t('COMPARE')));
    const sort = element('select');
    option(sort, 'start', t('ORDER_READY'));
    option(sort, 'payback', t('ORDER_PAYBACK'));
    option(sort, 'extraWorth', t('ORDER_WEEK'));
    control(section, 'ORDER', sort);
    const { grid, body } = table(['UPGRADE', 'COST', 'WHEN', 'PER_DAY', 'ENERGY', 'PAYBACK', 'WEEK']);
    section.append(grid);

    const worth = window.uipp_getResourcesWorth();
    const rows = planets.flatMap(planet => planet.plans.filter(plan => plan.mine)
      .map(plan => candidateStats(planet, plan, now, worth)));
    if (!rows.length) {
      const cell = body.insertRow().insertCell();
      cell.colSpan = 7;
      cell.textContent = t('NO_MINES');
    }

    function renderRows () {
      if (!rows.length) return;
      const score = row => sort.value === 'extraWorth' ? -row.extraWorth : row[sort.value];
      rows.sort((a, b) => score(a) - score(b) || a.start - b.start);
      body.replaceChildren();
      for (const { planet, plan, result, payback, extra } of rows) {
        const row = body.insertRow();
        const cost = planner.resources.map(resource => quantity(plan.costs[resource])).join(' / ');
        const status = plan.inProgress ? t('IN_PROGRESS') : (blocked(plan) ? t('CHECK_REQUIREMENTS') : ready(result, now));
        const values = [
          planet.name + ' · ' + label(plan),
          (plan.estimatedCost ? '≈ ' : '') + cost,
          status,
          plan.gain === null ? unknown : '+' + quantity(plan.gain * planner.day) + ' ' + resourceName(plan.mine),
          plan.energy === null ? unknown : '+' + quantity(plan.energy) + (energyShortfall(plan) ? ' · ' + t('ENERGY_SHORT') : ''),
          Number.isFinite(payback) ? time(payback) : unknown,
          extra === null ? unknown : '+' + quantity(extra) + ' ' + resourceName(plan.mine)
        ];
        for (const value of values) row.insertCell().textContent = value;
      }
    }
    sort.addEventListener('change', renderRows);
    renderRows();
    section.append(element('p', t('COMPARISON_NOTE')));
  }

  function addRoutes (section, planets, now) {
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

    function writeRoute (body, title, balances, steps) {
      const row = body.insertRow();
      row.insertCell().textContent = t(title);
      const stopped = steps.find(step => blocked(step) || step.inProgress);
      if (stopped) {
        row.insertCell().textContent = label(stopped) + ' · ' + t(stopped.inProgress ? 'IN_PROGRESS' : 'CHECK_REQUIREMENTS');
        row.insertCell().textContent = unknown;
        return null;
      }

      const result = planner.simulate(balances, steps);
      const reachedGoal = result.index === steps.length - 1;
      let startText;
      if (!reachedGoal) {
        startText = label(steps[result.index]) + ' · ' +
          (Number.isFinite(result.start) ? t('DURATION_UNKNOWN') : blockers(result));
      } else if (!Number.isFinite(result.start)) {
        startText = blockers(result);
      } else {
        startText = result.start === 0 ? t('READY_NOW') : date(result.start, now) + ' · ' + time(result.start);
      }
      row.insertCell().textContent = startText;
      row.insertCell().textContent = reachedGoal && Number.isFinite(result.start) ? finish(result.finish, now) : unknown;
      return reachedGoal && Number.isFinite(result.start) ? result : null;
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

      const goalStep = { ...goal, duration: durationFor(goal, goalHours) };
      const { grid, body } = table(['ROUTE', 'GOAL_START', 'GOAL_FINISH']);
      output.append(grid);
      const direct = writeRoute(body, 'SAVE', planet.balances, [goalStep]);
      if (!mine) return;
      if (mine.gain === null || energyShortfall(mine)) {
        output.append(element('p', t(mine.gain === null ? 'GAIN_UNKNOWN' : 'ENERGY_SHORT_ROUTE')));
        return;
      }

      const improved = writeRoute(body, 'UPGRADE_FIRST', planet.balances, [
        { ...mine, duration: durationFor(mine, mineHours) }, goalStep
      ]);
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
  }

  function render (myPlanets) {
    const now = Date.now();
    const current = window._getCurrentPlanetCoordinates().join(':');
    const isMoon = document.querySelector('meta[name=ogame-planet-type][content=moon]');
    const planets = myPlanets.map(planet => ({
      name: (planet.name ? planet.name + ' ' : '') + '[' + planet.coords.join(':') + ']',
      balances: planner.snapshot(planet.resources, now, !isMoon && planet.coords.join(':') === current),
      plans: planner.candidates(planet)
    }));
    const section = element('section', undefined, { class: 'uipp-upgrade-planner' });
    section.append(element('h3', t('TITLE')));
    if (!planets.length) {
      section.append(element('p', t('NO_DATA')));
      return section;
    }

    addComparison(section, planets, now);
    const withGoals = planets.filter(planet => planet.plans.length);
    if (withGoals.length) addRoutes(section, withGoals, now);
    section.append(element('p', t('ASSUMPTIONS')));
    return section;
  }

  window.uipp_upgradePlannerView = { render, ready, finish };
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
