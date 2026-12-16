(() => {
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
    if (slot.status === 'partial') return t('SHIP_SLOT_PARTIAL', { date: date(slot.seconds, now) });
    if (slot.status === 'idle') return t('SLOT_IDLE', { date: date((slot.seenAt - now) / 1000, now) });
    return t('SLOT_UNKNOWN');
  }

  function startText (seconds, slotKnown, now) {
    return t(slotKnown ? 'START_AT' : 'START_IF_FREE', {
      date: seconds === 0 ? t('NOW') : date(seconds, now)
    });
  }

  function timingLines (estimate, slot, now) {
    const resources = ready(estimate.ready, now);
    const queue = slotText(slot, now);
    if (Number.isFinite(estimate.seconds)) {
      return [startText(estimate.seconds, slot.status !== 'unknown' && slot.status !== 'partial', now), resources, queue];
    }
    return Number.isFinite(estimate.ready.seconds) ?
      [t('START_BLOCKED', { reason: blockers(estimate.atSlot) }), resources, queue] : [resources, queue];
  }

  function finish (seconds, now) {
    return Number.isFinite(seconds) ? t('FINISH_AT', { date: date(seconds, now) }) : t('DURATION_UNKNOWN');
  }

  function label (plan) {
    return technologyName(plan.id, plan.name) + ' ' + plan.next;
  }

  function technologyName (id, name) {
    const code = {
      1: 'METAL_MINE', 2: 'CRYSTAL_MINE', 3: 'DEUTERIUM_MINE', 31: 'LAB', 106: 'ESPIONAGE',
      113: 'ENERGY_TECH', 117: 'IMPULSE', 120: 'LASER', 121: 'ION', 122: 'PLASMA', 124: 'ASTRO'
    }[id];
    return code ? t(code) : name;
  }

  function element (tag, text, attributes) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    for (const [name, value] of Object.entries(attributes || {})) node.setAttribute(name, value);
    return node;
  }

  function sidebarMetric (label, value, note, state) {
    const metric = element('div', undefined, { class: 'uipp-estimate-metric' });
    if (state) metric.dataset.state = state;
    const details = element('dd', value);
    if (note) details.append(element('small', note));
    metric.append(element('dt', label), details);
    return metric;
  }

  function countdown (seconds) {
    let remaining = Math.ceil(seconds);
    const parts = [];
    for (const [unit, size] of [['DAY', planner.day], ['HOUR', 3600], ['MINUTE', 60], ['SECOND', 1]]) {
      const count = Math.floor(remaining / size);
      if (count || parts.length || unit === 'SECOND') parts.push(count + window._translate('TIME_' + unit));
      remaining %= size;
    }
    return parts.join(' ');
  }

  function sidebarPopulation ({ actual, required, missing, housing, food, maximum, recommendations, seconds }) {
    const format = value => value === null ? unknown : quantity(value);
    const section = element('div', undefined, { class: 'uipp-estimate-population' });
    section.append(element('h4', t('POPULATION')));
    const counts = element('dl', undefined, { class: 'uipp-estimate-counts' });
    counts.append(
      sidebarMetric(t('SIDEBAR_PRESENT'), format(actual)),
      sidebarMetric(t('SIDEBAR_REQUIRED'), format(required))
    );
    section.append(counts);
    if (actual !== null && required > 0) {
      section.append(element('progress', undefined, {
        max: required, value: Math.min(actual, required), 'aria-label': t('SIDEBAR_POPULATION_PROGRESS')
      }));
    }

    if (missing === 0) section.append(element('p', t('POPULATION_READY'), { 'data-state': 'ready' }));
    if (missing > 0) section.append(element('p', t('POPULATION_MISSING', { missing: quantity(missing) }), { 'data-state': 'warning' }));
    if (missing > 0 && Number.isFinite(seconds)) {
      section.append(element('p', t('POPULATION_WAIT', { time: countdown(seconds) })));
    } else if (missing !== 0 && !recommendations.length) {
      section.append(element('p', t('POPULATION_UNKNOWN')));
    }

    const limits = element('dl', undefined, { class: 'uipp-estimate-limits' });
    limits.append(
      sidebarMetric(t('SIDEBAR_SUSTAINABLE'), format(maximum), null, maximum !== null && maximum < required ? 'warning' : null),
      sidebarMetric(t('SIDEBAR_HOUSING'), format(housing), null, housing !== null && housing < required ? 'warning' : null),
      sidebarMetric(t('SIDEBAR_FOOD_SUPPORT'), format(food), null, food !== null && food < required ? 'warning' : null)
    );
    section.append(limits);

    if (recommendations.length) {
      section.append(element('h4', t('SIDEBAR_UPGRADES')));
      const upgrades = element('ul', undefined, { class: 'uipp-estimate-upgrades' });
      for (const { type, name, current, level } of recommendations) {
        const building = name || t(type === 'housing' ? 'POPULATION_HOUSING' : 'POPULATION_FOOD');
        const item = element('li');
        item.append(element('strong', building), element('span', level === null ?
          t('SIDEBAR_LEVEL_UNKNOWN') : t('SIDEBAR_LEVEL_CHANGE', { current: quantity(current), level: quantity(level) })));
        upgrades.append(item);
      }
      section.append(upgrades);
    }
    return section;
  }

  function sidebarTiming ({ estimate, slot, now, showSlot, canStart, unavailable, conditional, duration, lifeforms, settings }) {
    const section = element('div', undefined, { class: 'uipp-estimate-timing' });
    const summary = element('dl', undefined, { class: 'uipp-estimate-summary' });
    const starting = canStart && Number.isFinite(estimate.seconds);
    const needsCapacity = lifeforms?.recommendations.length > 0;
    const startLabel = t('SIDEBAR_START');
    if (starting) {
      const start = estimate.seconds === 0 ? t('NOW') : date(estimate.seconds, now);
      const condition = conditional ? t('SIDEBAR_CONDITIONAL') : slot.status === 'unknown' ? t('SIDEBAR_IF_FREE') : null;
      summary.append(sidebarMetric(startLabel, start, condition, 'ready'));
      if (duration !== null && !conditional) {
        summary.append(sidebarMetric(t('SIDEBAR_FINISH'), date(estimate.seconds + duration, now)));
      }
    } else {
      const needsRequirements = !showSlot || (unavailable && !conditional);
      const status = needsCapacity ? 'SIDEBAR_INCREASE_CAPACITY' : needsRequirements ? 'SIDEBAR_CHECK_REQUIREMENTS' : 'SIDEBAR_NO_ESTIMATE';
      summary.append(sidebarMetric(startLabel, t(status), null, 'warning'));
    }
    section.append(summary);

    const prerequisites = element('dl', undefined, { class: 'uipp-estimate-prerequisites' });
    const { ready: resources, atSlot } = estimate;
    if (!Number.isFinite(resources.seconds)) {
      prerequisites.append(sidebarMetric(t('SIDEBAR_RESOURCES'), blockers(resources), null, 'warning'));
    } else if (canStart && !starting) {
      prerequisites.append(sidebarMetric(t('SIDEBAR_RESOURCES'), blockers(atSlot), null, 'warning'));
    } else if (resources.seconds === 0) {
      prerequisites.append(sidebarMetric(t('SIDEBAR_RESOURCES'), t('SIDEBAR_AVAILABLE'), null, 'ready'));
    } else {
      const limiting = resources.limiting ? resourceName(resources.limiting) : null;
      const wait = t('SIDEBAR_IN', { time: countdown(resources.seconds) });
      prerequisites.append(sidebarMetric(t('SIDEBAR_RESOURCES'), limiting ? limiting + ' · ' + wait : wait,
        date(resources.seconds, now)));
    }
    if (showSlot) {
      const slotLabel = t('SIDEBAR_QUEUE');
      if (slot.status === 'busy') {
        prerequisites.append(sidebarMetric(t('SIDEBAR_QUEUE_BUSY'), date(slot.seconds, now),
          t('SIDEBAR_IN', { time: countdown(slot.seconds) })));
      }
      else if (slot.status === 'idle') {
        prerequisites.append(sidebarMetric(slotLabel, t('SIDEBAR_QUEUE_IDLE'), date((slot.seenAt - now) / 1000, now)));
      } else prerequisites.append(sidebarMetric(slotLabel, t('SIDEBAR_CHECK')));
    }
    if (Number.isFinite(settings?.factor) && settings.factor < 100) {
      const factor = (settings.factor / 100).toLocaleString(window._getUippLanguage(), {
        style: 'percent', maximumFractionDigits: 2
      });
      prerequisites.append(sidebarMetric(window._translate('STATS_PRODUCTION_FACTOR'), factor,
        t('RATE_NOTE', { energy: quantity(settings.energy.balance) }), 'warning'));
    }
    section.append(prerequisites);
    return section;
  }

  function transportComparison (onChange) {
    const section = element('details', undefined, { class: 'uipp-estimate-transport' });
    section.append(element('summary', t('TRANSPORT_COMPARE')));
    const reserves = element('fieldset', undefined, { class: 'uipp-transport-reserves' });
    reserves.append(element('legend', t('TRANSPORT_RESERVE')));
    const inputs = new Map(planner.resources.map(resource => {
      const input = element('input', undefined, { type: 'number', min: 0, max: Number.MAX_SAFE_INTEGER, step: 1 });
      const saved = window.config.transportReserve?.[resource];
      input.value = Number.isSafeInteger(saved) && saved >= 0 ? saved : 0;
      const label = element('label', resourceName(resource));
      label.append(input);
      reserves.append(label);
      return [resource, input];
    }));
    const output = element('div');
    section.append(reserves, output);

    function reserveValues () {
      return Object.fromEntries([...inputs].map(([resource, input]) => [resource, input.valueAsNumber || 0]));
    }

    function valid () {
      return [...inputs.values()].every(input => input.validity.valid);
    }

    reserves.addEventListener('input', onChange);
    reserves.addEventListener('change', () => {
      if (!valid()) return;
      window.config.transportReserve = reserveValues();
      window._saveConfig();
    });
    section.addEventListener('toggle', onChange);

    function update ({ now, canStart, estimate, slot, lifeforms, compareTransport }) {
      if (!section.open) return;
      const result = element('div');
      if (!canStart) {
        result.append(element('p', t('SIDEBAR_CHECK_REQUIREMENTS')));
      } else if (estimate.ready.seconds === 0) {
        result.append(element('p', t('TRANSPORT_AVAILABLE')));
      } else {
        const rows = element('dl');
        const local = Number.isFinite(estimate.seconds);
        rows.append(sidebarMetric(t('TRANSPORT_LOCAL'), local ? t('SIDEBAR_IN', { time: countdown(estimate.seconds) }) :
          t('SIDEBAR_NO_ESTIMATE'), local ? date(estimate.seconds, now) : null));
        result.append(rows);
        if (!valid()) result.append(element('p', t('TRANSPORT_INVALID')));
        else if (local && estimate.seconds === Math.max(slot.seconds, lifeforms?.seconds ?? 0)) {
          result.append(element('p', t('TRANSPORT_WAIT')));
        } else {
          const route = compareTransport(reserveValues());
          if (route.option) renderTransport(rows, route.option, estimate.seconds, now);
          else result.append(element('p', t('TRANSPORT_' + route.status)));
        }
      }
      if (!result.isEqualNode(output.firstChild)) output.replaceChildren(result);
    }
    return { section, update };
  }

  function renderTransport (rows, { source, seenAt, start, outbound, load, cargo, fuel }, local, now) {
    const coordinates = '[' + source.coords.join(':') + ']';
    const from = [source.name, coordinates].filter(Boolean).join(' ');
    const delta = Math.round(local - start);
    const difference = Number.isFinite(delta) ? t(delta === 0 ? 'TRANSPORT_EQUAL' : delta > 0 ?
      'TRANSPORT_GAIN' : 'TRANSPORT_LOSS', { time: countdown(Math.abs(delta)) }) : null;
    rows.append(
      sidebarMetric(t('TRANSPORT_FROM'), from, t('TRANSPORT_SEEN', { date: date((seenAt - now) / 1000, now) })),
      sidebarMetric(t('TRANSPORT_START'), t('SIDEBAR_IN', { time: countdown(start) }), difference, delta > 0 ? 'ready' : null),
      sidebarMetric(t('TRANSPORT_ARRIVAL'), countdown(outbound)),
      sidebarMetric(t('TRANSPORT_RETURN'), countdown(outbound * 2)),
      sidebarMetric(t('TRANSPORT_LOAD'), planner.resources.filter(resource => load[resource] > 0)
        .map(resource => quantity(load[resource]) + ' ' + resourceName(resource)).join(' · ')),
      sidebarMetric(t('TRANSPORT_FLEET'), t('TRANSPORT_CARGO', { count: quantity(cargo) }),
        t('TRANSPORT_FUEL', { fuel: quantity(fuel) }))
    );
    rows.after(element('p', t('TRANSPORT_NOTE')));
  }

  function createSidebar (showTransport, onTransportChange) {
    const panel = element('section', undefined, { class: 'uipp-upgrade-estimates' });
    panel.hidden = true;
    panel.append(element('h3', t('TIMING')));
    const timing = element('div');
    const population = element('div');
    panel.append(timing, population);
    const transport = showTransport ? transportComparison(onTransportChange) : null;
    if (transport) panel.append(transport.section);

    function update (data) {
      const times = sidebarTiming(data);
      if (!times.isEqualNode(timing.firstChild)) timing.replaceChildren(times);
      if (data.lifeforms) {
        const lifeforms = sidebarPopulation(data.lifeforms);
        if (!lifeforms.isEqualNode(population.firstChild)) population.replaceChildren(lifeforms);
      }
      transport?.update(data);
    }
    return { panel, update };
  }

  function table (headers) {
    const grid = element('table', undefined, { class: 'uipp-table bordered' });
    const row = grid.createTHead().insertRow();
    for (const header of headers) row.append(element('th', t(header), { scope: 'col' }));
    return { grid, body: grid.createTBody() };
  }

  function showTable (section, grid, label) {
    const scroll = element('div', undefined, {
      class: 'uipp-stats-scroll', tabindex: 0, role: 'region',
      'aria-label': window._translate('STATS_TABLE') + ' · ' + t(label)
    });
    labelCells(grid);
    scroll.append(grid);
    section.append(scroll);
  }

  function labelCells (grid) {
    const headers = [...grid.tHead.rows[0].cells];
    for (const row of grid.tBodies[0].rows) {
      for (const cell of row.cells) {
        if (cell.colSpan !== 1 || cell.tagName !== 'TD' || cell.hasAttribute('data-label')) continue;
        cell.dataset.label = headers[cell.cellIndex].textContent;
        const content = element('div');
        content.append(...cell.childNodes);
        cell.append(content);
      }
    }
  }

  function notes (parent, ...paragraphs) {
    const disclosure = element('details', undefined, { class: 'uipp-plan-notes' });
    disclosure.append(element('summary', t('ESTIMATE_NOTES')), ...paragraphs.map(text => element('p', text)));
    parent.append(disclosure);
  }

  function timingCell (cell, lines) {
    cell.append(element('div', lines[0], { class: 'uipp-plan-result' }));
    if (lines.length > 1) notes(cell, ...lines.slice(1));
  }

  function control (parent, title, input) {
    const text = t(title);
    const labelNode = element('label');
    labelNode.className = 'uipp-plan-control';
    input.setAttribute('aria-label', text);
    labelNode.append(element('span', text), input);
    parent.append(labelNode);
    return labelNode;
  }

  function option (select, value, text) {
    select.append(element('option', text, { value }));
  }

  function productionLabel (gain, seconds) {
    if (!gain || seconds === null) return unknown;
    const parts = planner.resources.filter(resource => gain.totals[resource] > 0)
      .map(resource => '+' + quantity(gain.totals[resource] * seconds) + ' ' + resourceName(resource));
    return (parts.join(' · ') || '0') + (gain.partial ? ' · ' + t('PARTIAL_OUTPUT') : '');
  }

  function addComparison (section, planets, chosenPlanet, getSlot) {
    const controls = element('div', undefined, { class: 'uipp-plan-controls' });
    section.append(controls);
    const sort = element('select');
    option(sort, 'start', t('ORDER_READY'));
    option(sort, 'payback', t('ORDER_PAYBACK'));
    option(sort, 'extraWorth', t('ORDER_WEEK'));
    control(controls, 'ORDER', sort);
    const scope = element('select');
    option(scope, 'planet', t('SELECTED_PLANET'));
    option(scope, 'all', t('ALL_PLANETS'));
    if (planets.length > 1) control(controls, 'COMPARISON_SCOPE', scope);
    const lifeformBonus = element('input', undefined, { type: 'number', min: '0', step: 'any', value: '0' });
    if (planets.some(planet => planet.plans.some(plan => plan.id >= 11200 && plan.globalProduction))) {
      control(controls, 'LIFEFORM_BONUS', lifeformBonus);
    }
    const { grid, body } = table(['UPGRADE', 'COST', 'TIMING', 'PER_DAY', 'ENERGY', 'PAYBACK', 'WEEK']);
    showTable(section, grid, 'COMPARE');

    const worth = window.uipp_getResourcesWorth();
    function renderRows () {
      const now = Date.now();
      const bonus = Math.max(0, lifeformBonus.valueAsNumber || 0);
      const all = scope.value === 'all';
      const rows = (all ? planets : [chosenPlanet()]).flatMap(planet => {
        const balances = planner.snapshot(planet.resources, now, planet.isCurrent);
        return planet.plans.filter(plan => plan.mine || plan.productionBonus)
          .map(plan => planner.compareProduction(planet, plan, {
            balances, slot: getSlot(planet, plan, now), worth, planets, lifeformBonus: bonus
          }));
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
        const title = element('th', label(plan), { scope: 'row' });
        row.append(title);
        if (all) title.append(element('small', planet.name, { class: 'uipp-plan-context' }));
        if (plan.globalProduction) title.append(element('small', t('EMPIRE_OUTPUT'), { class: 'uipp-plan-context' }));
        row.insertCell().textContent = (plan.estimatedCost ? '≈ ' : '') + cost;
        const timing = row.insertCell();
        if (plan.inProgress || planner.blocked(plan)) {
          timing.textContent = t(plan.inProgress ? 'IN_PROGRESS' : 'CHECK_REQUIREMENTS');
        } else {
          timingCell(timing, timingLines(estimate, slot, now));
        }
        const values = [
          productionLabel(gain, planner.day),
          plan.energy === null || plan.energyBalance === null ? unknown :
            (plan.energy > 0 ? '+' : '') + quantity(plan.energy) +
            (plan.energyBalance < 0 || planner.energyShortfall(plan) ? ' · ' + t('ENERGY_SHORT') : ''),
          Number.isFinite(payback) ? time(payback) : unknown,
          productionLabel(gain, extraSeconds)
        ];
        for (const value of values) row.insertCell().textContent = value;
      }
      labelCells(grid);
    }
    sort.addEventListener('change', renderRows);
    scope.addEventListener('change', renderRows);
    lifeformBonus.addEventListener('input', renderRows);
    renderRows();
    notes(section, t('COMPARISON_NOTE'), ...(
      planets.some(planet => planet.plans.some(plan => plan.measuredMine)) ? [t('MINE_OBSERVATION_NOTE')] : []));
    return renderRows;
  }

  function addRoutes (section, selectedPlanet, getSlot) {
    const controls = element('div', undefined, { class: 'uipp-plan-controls' });
    section.append(controls);
    const goalSelect = element('select');
    const mineSelect = element('select');
    const goalHours = element('input', undefined, { type: 'number', min: '0', step: 'any' });
    const mineHours = element('input', undefined, { type: 'number', min: '0', step: 'any' });
    control(controls, 'GOAL', goalSelect);
    control(controls, 'FIRST_MINE', mineSelect);
    const goalTimeField = control(controls, 'GOAL_HOURS', goalHours);
    const mineTimeField = control(controls, 'MINE_HOURS', mineHours);
    const output = element('div');
    section.append(output);

    function updateGoals () {
      goalSelect.replaceChildren();
      const planet = selectedPlanet();
      for (const [index, plan] of planet.plans.entries()) option(goalSelect, index, label(plan));
      controls.hidden = !planet.plans.length;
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
      row.append(element('th', t(title), { scope: 'row' }));
      const stopped = steps.find(step => planner.blocked(step) || step.inProgress);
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
      if (!goal) {
        output.append(element('p', t('NO_MINES')));
        return;
      }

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
      const direct = writeRoute(body, 'SAVE', balances, [goalStep], now);
      showTable(output, grid, 'ROUTES');
      if (!mine) return;
      if (mine.gain === null || planner.energyShortfall(mine)) {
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
        output.prepend(element('p', difference, { class: 'uipp-plan-callout' }));
      }
      labelCells(grid);
    }

    goalSelect.addEventListener('change', updateMines);
    mineSelect.addEventListener('change', updateInputs);
    goalHours.addEventListener('input', renderRoutes);
    mineHours.addEventListener('input', renderRoutes);
    updateGoals();
    return { updateGoals, renderRoutes };
  }

  function addGoalPath (section, chosenPlanet, getSlot) {
    const controls = element('div', undefined, { class: 'uipp-plan-controls' });
    const goalSelect = element('select');
    const level = element('input', undefined, { type: 'number', min: 1, max: planner.maxGoalLevel, step: 1, required: '' });
    const output = element('div');
    control(controls, 'UPGRADE', goalSelect);
    control(controls, 'TARGET_LEVEL', level);
    section.append(controls, output);
    notes(section, t('MULTISTEP_NOTE'));
    const key = planet => planet.coords.join(':');
    const saved = window.config.planningGoal;
    planner.goalIds.forEach(id => option(goalSelect, id, technologyName(id)));
    if (planner.goalIds.includes(saved?.id)) goalSelect.value = saved.id;
    const manual = new Map(Object.entries(saved?.durations || {}));

    function suggestedLevel () {
      return Math.min(planner.maxGoalLevel, (planner.knownLevel(chosenPlanet(), Number(goalSelect.value)) ?? 0) + 1);
    }

    function save () {
      if (!level.validity.valid) return;
      window.config.planningGoal = {
        planet: key(chosenPlanet()), id: Number(goalSelect.value), target: level.valueAsNumber,
        durations: Object.fromEntries(manual)
      };
      window._saveConfig();
    }

    function renderPath () {
      output.replaceChildren();
      const planet = chosenPlanet();
      const path = planner.goalPath(planet, Number(goalSelect.value), level.valueAsNumber);
      if (!path) {
        output.append(element('p', t('TARGET_RANGE', { max: planner.maxGoalLevel })));
        return;
      }
      const summary = element('div', undefined, { class: 'uipp-goal-summary' });
      output.append(summary);
      if (path.current !== null) {
        summary.append(element('p', t('GOAL_PROGRESS', { current: path.current, target: level.valueAsNumber })));
      }
      if (path.unknownLevels.length) {
        const missing = path.unknownLevels.map(([id, target]) => technologyName(id) + ' ' + target).join(' · ');
        output.append(element('p', t('LEVELS_UNKNOWN', { levels: missing })));
      } else if (!path.steps.length) {
        output.append(element('p', t('GOAL_REACHED')));
        return;
      }
      if (!path.steps.length) return;

      const now = Date.now();
      const balances = planner.snapshot(planet.resources, now, planet.isCurrent);
      const steps = path.steps.map(step => {
        const durationKey = [key(planet), step.id, step.next].join('/');
        return { ...step, durationKey, duration: step.duration ?? planner.number(manual.get(durationKey)), slot: getSlot(planet, step, now) };
      });
      const costs = planner.resources.map(resource => quantity(steps.reduce((sum, step) => sum + step.costs[resource], 0)));
      summary.append(element('p', t(path.unknownLevels.length ? 'KNOWN_COSTS' : 'TOTAL_COSTS', { costs: costs.join(' / ') })));
      const running = steps.find(step => step.inProgress);
      const timings = running || path.unknownLevels.length ? [] : planner.timeline(balances, steps);
      const final = timings.at(-1);
      if (running) output.append(element('p', t('GOAL_RUNNING', { upgrade: label(running) })));
      if (final?.index === steps.length - 1 && Number.isFinite(final.finish)) summary.append(element('p', finish(final.finish, now)));
      if (timings.length && steps.some(step => step.slot.status === 'unknown')) output.append(element('p', t('GOAL_SLOT_NOTE')));

      const { grid, body } = table(['UPGRADE', 'COST', 'STEP_HOURS', 'TIMING']);
      grid.classList.add('uipp-goal-table');
      steps.forEach((step, index) => {
        const row = body.insertRow();
        const title = label(step);
        row.append(element('th', title, { scope: 'row' }));
        const price = planner.resources.map(resource => quantity(step.costs[resource])).join(' / ');
        row.insertCell().textContent = (step.estimatedCost ? '≈ ' : '') + price;
        const durationCell = row.insertCell();
        if (path.steps[index].duration === null && !step.inProgress) {
          const input = element('input', undefined, {
            type: 'number', min: '0.0001', step: 'any', 'aria-label': t('STEP_HOURS') + ' · ' + title
          });
          input.value = step.duration === null ? '' : step.duration / 3600;
          input.addEventListener('change', () => {
            if (!input.validity.valid) return;
            if (input.value) manual.set(step.durationKey, input.valueAsNumber * 3600);
            else manual.delete(step.durationKey);
            save();
            renderPath();
          });
          durationCell.append(input);
        } else {
          durationCell.textContent = step.inProgress ? unknown : time(step.duration);
        }
        const timing = row.insertCell();
        const result = timings[index];
        if (step.inProgress) timing.textContent = t('IN_PROGRESS');
        else if (!result) timing.textContent = unknown;
        else if (!Number.isFinite(result.start)) timing.textContent = blockers(result);
        else {
          timing.append(element('div', startText(result.start, step.slot.status !== 'unknown', now)),
            element('div', finish(result.finish, now)));
        }
      });
      showTable(output, grid, 'MULTISTEP');
    }

    function updatePlanet () {
      const savedGoal = window.config.planningGoal;
      level.value = key(chosenPlanet()) === savedGoal?.planet && Number(goalSelect.value) === savedGoal.id ?
        savedGoal.target : suggestedLevel();
      renderPath();
    }

    goalSelect.addEventListener('change', () => {
      level.value = suggestedLevel();
      save();
      renderPath();
    });
    level.addEventListener('change', () => { save(); renderPath(); });
    updatePlanet();
    return { updatePlanet, renderPath };
  }

  function addEnergy (section, chosenPlanet, getSlot) {
    const output = element('div');
    section.append(output);

    function update () {
      output.replaceChildren();
      const planet = chosenPlanet();
      const settings = window.uipp_resourceSettings?.forEstimate(planet);
      if (!settings) {
        output.append(element('p', window._translate('STATS_PRODUCTION_READ')));
        return;
      }
      const balance = settings.energy.balance;
      const sign = value => (value > 0 ? '+' : '') + quantity(value);
      output.append(element('p', window._translate('STATS_ENERGY_BALANCE') + ' ' + sign(balance), { class: 'uipp-plan-callout' }));
      if (balance >= 0) {
        output.append(element('p', t(settings.factor < 100 && settings.factor !== null ? 'ENERGY_FACTOR_CHECK' : 'ENERGY_OK')));
        return;
      }
      const options = window.uipp_energyPlanner.compare(planet, settings);
      const { grid, body } = table(['UPGRADE', 'COST', 'TIMING', 'ENERGY', 'ENERGY_AFTER']);
      const now = Date.now();
      const balances = planner.snapshot(planet.resources, now, planet.isCurrent);
      for (const action of options) {
        const row = body.insertRow();
        const name = action.id === 4 ? t('ENERGY_SOLAR') + ' ' + action.level :
          t('ENERGY_SATELLITES') + ' × ' + quantity(action.count);
        row.append(element('th', name, { scope: 'row' }));
        row.insertCell().textContent = (action.approximateCost ? '≈ ' : '') +
          planner.resources.map(resource => quantity(action.costs[resource])).join(' / ');
        const timing = row.insertCell();
        const slot = getSlot(planet, action, now);
        const estimate = planner.startEstimate(balances, action.costs, slot.seconds);
        if (action.locked) timing.textContent = t('CHECK_REQUIREMENTS');
        else {
          timingCell(timing, timingLines(estimate, slot, now));
          if (action.duration === null) timing.append(element('div', t('ENERGY_DURATION_READ')));
          else {
            timing.append(element('div', '≈ ' + time(action.duration)));
            if (Number.isFinite(estimate.seconds) && ['idle', 'busy'].includes(slot.status) && action.locked === false) {
              timing.append(element('div', finish(estimate.seconds + action.duration, now)));
            }
          }
        }
        row.insertCell().textContent = t('ENERGY_RESULT', { gain: sign(action.energy), balance: sign(action.balance) });
        row.insertCell().textContent = action.production ? planner.resources.map(resource => {
          const value = action.production[resource];
          return resourceName(resource) + ' ' + (value === null ? unknown : quantity(value));
        }).join(' · ') : unknown;
      }
      if (options.length) showTable(output, grid, 'ENERGY_RECOVERY');
      if (!options.some(action => action.id === 4)) output.append(element('p', t('ENERGY_SOLAR_READ')));
      if (!options.some(action => action.id === 212)) output.append(element('p', t('ENERGY_SATELLITES_READ')));
      notes(output, t('ENERGY_ASSUMPTIONS'));
    }

    return update;
  }

  function addDefense (section, chosenPlanet) {
    const controls = element('div', undefined, { class: 'uipp-plan-controls' });
    const role = element('select');
    const batch = element('input', undefined, { type: 'number', min: 1, max: 1000000, step: 1, value: 10, required: '' });
    for (const name of ['LIGHT', 'HEAVY', 'SHIELD']) option(role, name, t('DEFENSE_' + name));
    control(controls, 'DEFENSE_ROLE', role);
    const quantityField = control(controls, 'DEFENSE_AMOUNT', batch);
    const output = element('div');
    const inventory = element('details', undefined, { class: 'uipp-stats-details' });
    inventory.append(element('summary', t('DEFENSE_INVENTORY')));
    const inventoryData = element('div');
    inventory.append(inventoryData);
    section.append(controls, output, inventory);
    notes(section, t('DEFENSE_NOTE'));

    function choosePriority () {
      const known = chosenPlanet().planningDefense;
      const hasLight = [401, 402].some(id => known?.[id]?.count > 0);
      const missingDome = [407, 408].some(id => known?.[id]?.count === 0 && known[id].locked === false);
      const hasHeavy = [404, 406].some(id => known?.[id]?.count > 0);
      const unlockedHeavy = [404, 406].some(id => known?.[id]?.locked === false);
      role.value = hasLight && missingDome ? 'SHIELD' : hasLight && !hasHeavy && unlockedHeavy ? 'HEAVY' : 'LIGHT';
      renderDefense();
    }

    function renderDefense () {
      const planet = chosenPlanet();
      const now = Date.now();
      const stamp = planner.number(planet.planningDefenseAt);
      inventoryData.replaceChildren(element('p', stamp > 0 ?
        t('DEFENSE_SEEN', { date: date((stamp - now) / 1000, now) }) : t('DEFENSE_READ')));
      const bonuses = window.config.lifeformDefense;
      inventoryData.append(element('p', Number.isFinite(bonuses?.seenAt) ?
        t('DEFENSE_BONUS_SEEN', { date: date((bonuses.seenAt - now) / 1000, now) }) : t('DEFENSE_BONUS_READ')));
      const { grid: counts, body: inventoryRows } = table(['UPGRADE', 'DEFENSE_OWNED', 'DEFENSE_HULL', 'DEFENSE_SHIELD_BONUS', 'DEFENSE_ATTACK']);
      for (const [id, record] of Object.entries(planet.planningDefense || {})) {
        if (!record?.name && record?.count == null) continue;
        const row = inventoryRows.insertRow();
        row.append(element('th', record.name || t('DEFENSE_UNIT_' + id), { scope: 'row' }));
        row.insertCell().textContent = record.count == null ? unknown : quantity(record.count);
        const bonus = bonuses?.units?.[id];
        for (const key of ['hull', 'shield', 'attack']) {
          const value = bonus?.[key];
          row.insertCell().textContent = Number.isFinite(value) ?
            (value / 100).toLocaleString(window._getUippLanguage(), { style: 'percent', maximumFractionDigits: 3, signDisplay: 'exceptZero' }) :
            unknown;
        }
      }
      if (inventoryRows.rows.length) showTable(inventoryData, counts, 'DEFENSE_INVENTORY');
      output.replaceChildren();
      if (!(stamp > 0)) output.append(element('p', t('DEFENSE_READ')));
      quantityField.hidden = role.value === 'SHIELD';
      if (!quantityField.hidden && !batch.validity.valid) return;

      const balances = planner.snapshot(planet.resources, now, planet.isCurrent);
      const units = planner.defenseOptions(planet, balances, role.value, quantityField.hidden ? 1 : batch.valueAsNumber);
      const name = unit => unit.name || t('DEFENSE_UNIT_' + unit.id);
      const preferred = units.filter(unit => unit.usable && Number.isFinite(unit.ready.seconds))
        .sort((a, b) => a.ready.seconds - b.ready.seconds)[0];
      if (preferred) output.append(element('p', t('DEFENSE_PICK', { unit: name(preferred), count: quantity(preferred.batch) }),
        { class: 'uipp-plan-callout' }));
      const { grid, body } = table(['UPGRADE', 'DEFENSE_OWNED', 'COST', 'DEFENSE_AFFORD', 'TIMING']);
      for (const unit of units) {
        const row = body.insertRow();
        row.append(element('th', name(unit), { scope: 'row' }));
        row.insertCell().textContent = unit.count === null ? unknown : quantity(unit.count);
        const costs = planner.resources.map(resource => quantity(unit.costs[resource]));
        row.insertCell().textContent = (unit.estimatedCost ? '≈ ' : '') + costs.join(' / ');
        row.insertCell().textContent = unit.complete ? '0' : unit.usable && unit.affordable !== null ? quantity(unit.affordable) : unknown;
        row.insertCell().textContent = unit.complete ? t('DEFENSE_BUILT') : unit.locked ? t('CHECK_REQUIREMENTS') :
          unit.usable ? ready(unit.ready, now) : t('DEFENSE_VERIFY');
      }
      showTable(output, grid, 'DEFENSE');
      notes(output, t('DEFENSE_HELP_' + role.value));
    }

    role.addEventListener('change', renderDefense);
    batch.addEventListener('input', renderDefense);
    choosePriority();
    return choosePriority;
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
    updateOpenPlanner = null;
    if (!planets.length) {
      section.append(element('p', t('NO_DATA')));
      return section;
    }

    let timings = planner.queueTimings();
    const getSlot = (planet, plan, now) => planner.queueSlot(timings, plan.id, planet.id, now);
    const toolbar = element('div', undefined, { class: 'uipp-plan-toolbar' });
    const select = element('select');
    planets.forEach((planet, index) => option(select, index, planet.name));
    const savedPlanet = window.config.planningGoal?.planet;
    const savedIndex = planets.findIndex(planet => planet.coords.join(':') === savedPlanet);
    select.selectedIndex = savedIndex >= 0 ? savedIndex : Math.max(0, planets.findIndex(planet => planet.isCurrent));
    control(toolbar, 'PLANET', select);
    const chosenPlanet = () => planets[Number(select.value)];
    const nav = element('div', undefined, { class: 'uipp-plan-nav', role: 'group',
      'aria-label': window._translate('STATS_TAB_PLANNER') });
    toolbar.append(nav);
    section.append(toolbar);

    const views = new Map();
    for (const key of ['GOAL', 'PRODUCTION', 'ROUTES', 'ENERGY', 'DEFENSE']) {
      const title = t('VIEW_' + key);
      const button = element('button', title, { type: 'button', 'aria-pressed': 'false' });
      const panel = element('section', undefined, { 'aria-label': title, class: 'uipp-plan-view' });
      panel.hidden = true;
      nav.append(button);
      section.append(panel);
      views.set(key, { button, panel });
    }

    const goal = addGoalPath(views.get('GOAL').panel, chosenPlanet, getSlot);
    const updateComparison = addComparison(views.get('PRODUCTION').panel, planets, chosenPlanet, getSlot);
    const routesPanel = views.get('ROUTES').panel;
    const routes = addRoutes(routesPanel, chosenPlanet, getSlot);
    notes(routesPanel, t('ASSUMPTIONS'));
    const updateEnergy = addEnergy(views.get('ENERGY').panel, chosenPlanet, getSlot);
    const updateDefense = addDefense(views.get('DEFENSE').panel, chosenPlanet);
    const refresh = { GOAL: goal.renderPath, PRODUCTION: updateComparison, ROUTES: routes.renderRoutes, ENERGY: updateEnergy };
    let active;
    function show (key) {
      active = key;
      for (const [view, { button, panel }] of views) {
        panel.hidden = view !== key;
        button.setAttribute('aria-pressed', String(view === key));
      }
      refresh[key]?.();
    }
    for (const [key, { button }] of views) button.addEventListener('click', () => show(key));
    function updatePlanet () {
      goal.updatePlanet();
      routes.updateGoals();
      updateDefense();
      if (active === 'PRODUCTION' || active === 'ENERGY') refresh[active]();
    }
    select.addEventListener('change', updatePlanet);
    section.addEventListener('uipp-show-energy', event => {
      const index = planets.findIndex(planet => planet.coords.join(':') === event.detail);
      if (index < 0) return;
      if (select.selectedIndex !== index) {
        select.selectedIndex = index;
        updatePlanet();
      }
      show('ENERGY');
      views.get('ENERGY').button.focus();
    });
    show('GOAL');

    updateOpenPlanner = () => {
      if (!section.isConnected) return;
      timings = planner.queueTimings();
      refresh[active]?.();
    };
    return section;
  }

  window.uipp_upgradePlannerView = { render, createSidebar };
})();
