(() => {
  'use strict';

  const { runtime, storage } = globalThis.browser ?? globalThis.chrome;
  const { keyPrefix, staleAfter, language, fromStorage, render } = globalThis.uippProduction;
  const panelSelector = '[data-uipp-production]';
  const boxes = {
    building: ['productionboxbuildingcomponent', 'buildingCountdown'],
    research: ['productionboxresearchcomponent', 'researchCountdown'],
    lfbuilding: ['productionboxlfbuildingcomponent', 'lfbuildingCountdown'],
    lfresearch: ['productionboxlfresearchcomponent', 'lfresearchCountdown']
  };
  const shipBoxes = {
    shipyard: ['productionboxshipyardcomponent', 'productionboxdefensecomponent'],
    shipyardExtended: ['productionboxextendedshipyardcomponent', 'productionboxextendeddefensecomponent']
  };
  const shipCounts = '.shipSumCount, .productionLevel, .first .amount';
  const sources = [...Object.values(boxes).flat().map(id => '#' + id),
    ...Object.values(shipBoxes).flat().map(id => '#' + id), '.productionDetails', '.technology[data-technology]'].join(', ');
  const legacyTimers = [...Object.values(boxes).map(([, id]) => '#' + id), '#restTimeship2', shipCounts].join(', ');
  const technologySelector = '.technology[data-status="active"][data-technology]';
  const observations = new Map();
  const textTimers = new WeakMap();
  let watching = false;
  let frame = null;
  let clock = null;
  let queueExpiry;
  let latestRead = 0;
  let queueTimingsPending = true;
  let renderedPanel;

  const focused = () => document.visibilityState === 'visible' && document.hasFocus();

  async function sendProductionMessage (message) {
    const reply = await runtime.sendMessage(message);
    if (reply?.error) throw new Error(reply.error);
  }
  const meta = name => document.querySelector('meta[name="' + name + '"]')?.content;
  const clean = value => String(value || '').trim().replace(/\s+/g, ' ').slice(0, 120);
  const numericId = value => /^\d+$/.test(value || '') ? value : null;
  const visible = element => element && element.getClientRects().length > 0 &&
    getComputedStyle(element).visibility === 'visible';
  const hasVisible = (root, selector) => [...root.querySelectorAll(selector)].some(visible);

  function timeEnd (timer, now) {
    const raw = Number(timer?.getAttribute('data-end'));
    if (Number.isFinite(raw) && raw > 0) {
      const stamp = raw < 1e12 ? raw * 1000 : raw;
      return Number.isFinite(new Date(stamp).getTime()) ? stamp : null;
    }

    // Older pages may expose only the clock text.
    const text = clean(timer?.textContent);
    const parts = /^(?:(\d+):)?([0-5]?\d):([0-5]\d)$/.exec(text);
    if (!parts) {
      if (timer) textTimers.delete(timer);
      return null;
    }
    const seconds = Number(parts[1] || 0) * 3600 + Number(parts[2]) * 60 + Number(parts[3]);
    if (!Number.isFinite(seconds)) return null;
    const previous = textTimers.get(timer);
    if (previous?.text === text) return previous.endAt;
    const projected = Math.floor(now / 1000) * 1000 + seconds * 1000;
    const endAt = previous && Math.abs(previous.endAt - projected) <= 1000 ? previous.endAt : projected;
    textTimers.set(timer, { text, endAt });
    return endAt;
  }

  function technologyType (element) {
    const id = Number(element.dataset.technology);
    if (id > 0 && id < 100) return 'building';
    if (id >= 100 && id < 200) return 'research';
    const group = id % 1000;
    if (id >= 11000 && id < 15000 && group >= 100 && group < 200) return 'lfbuilding';
    if (id >= 11000 && id < 15000 && group >= 200 && group < 300) return 'lfresearch';
    return null;
  }

  function planetLabels () {
    const planets = new Map();
    for (const link of document.querySelectorAll('#planetList a.planetlink[href], #planetList a.moonlink[href]')) {
      const id = numericId(new URL(link.href, location.href).searchParams.get('cp'));
      if (!id) continue;
      const row = link.closest('.smallplanet') || link.parentElement;
      const coords = clean(row?.querySelector('.planet-koords')?.textContent);
      const name = clean(link.querySelector('.planet-name')?.textContent);
      planets.set(id, [name, coords].filter(Boolean).join(' '));
    }
    return planets;
  }

  function productionName (root, technology) {
    const name = root.querySelector('.productionName, .first .name, .buildname, .first .buildingName');
    const queueLink = root.querySelector('.first .queuePic')?.closest('a');
    const title = queueLink?.getAttribute('title');
    return clean(name?.firstChild?.textContent) || clean(name?.textContent) ||
      clean(technology?.getAttribute('aria-label') || queueLink?.getAttribute('aria-label') ||
        (title && !title.includes('<') ? title : queueLink?.textContent));
  }

  function productionLevel (root, technology) {
    const displayed = root.querySelector('.productionLevel, .first .level') || technology?.querySelector('.targetlevel');
    return numericId(displayed?.getAttribute('data-value')) || clean(displayed?.textContent).match(/\b\d+\b/)?.[0] || '';
  }

  function shipyardObservation (root, timer, now, place, detailed) {
    const endAt = timeEnd(timer, now);
    if (endAt === null) return null;
    const amount = root.querySelector(shipCounts);
    const digits = clean(amount?.getAttribute('data-value') || amount?.textContent)
      .match(/\d{1,3}(?:[.,\s'’]\d{3})+|\d+/)?.[0].replace(/\D/g, '');
    const quantity = Number(digits);
    const queued = [...root.querySelectorAll('.queue :is(.queuePic, img)')];
    const queueTimers = [...root.querySelectorAll('.queue time[data-end]')];
    const lastTimer = queued.length ? queued.at(-1).closest('td, li')?.querySelector('time[data-end]') : queueTimers.at(-1);
    const lastEndAt = timeEnd(lastTimer, now);
    const queueEndAt = lastEndAt >= endAt ? lastEndAt : detailed && !queued.length && !queueTimers.length ? endAt : null;
    const link = root.querySelector('.first .queuePic')?.closest('a');
    return {
      endAt, queueEndAt, place, quantity: Number.isSafeInteger(quantity) && quantity > 0 ? quantity : null,
      name: productionName(root) || clean(link?.querySelector('img')?.alt)
    };
  }

  function readQueues (now, planetId, places) {
    const records = new Map();
    const currentPlace = places.get(planetId) || clean(meta('ogame-planet-name'));
    const active = [...document.querySelectorAll(technologySelector)].filter(visible);
    const add = (type, id, record) => {
      if (type === 'research') id = 'global';
      if (!id) return;
      const key = type + ':' + id;
      const entry = records.get(key);
      if (!entry || entry.endAt === null || (record.endAt !== null && record.endAt < entry.endAt)) {
        records.set(key, { type, level: '', ...record });
      } else if (record.endAt === entry.endAt) {
        entry.name ||= record.name;
        entry.place ||= record.place;
        entry.level ||= record.level || '';
        entry.quantity ??= record.quantity;
        entry.queueEndAt ??= record.queueEndAt;
      }
    };

    for (const [type, [boxId, timerId]] of Object.entries(boxes)) {
      const box = document.getElementById(boxId);
      const legacy = document.getElementById(timerId);
      const root = visible(box) ? box : (visible(legacy) ? legacy.closest('.content') : null);
      if (!visible(root)) continue;
      const timer = [...root.querySelectorAll('time[data-end], #' + timerId)].find(visible);
      const technology = active.find(element => technologyType(element) === type);
      const endAt = timeEnd(timer, now);
      const place = type === 'research' ? '' : currentPlace;
      if (endAt !== null) {
        add(type, planetId, { endAt, name: productionName(root, technology), place, level: productionLevel(root, technology) });
      } else if (!technology && hasVisible(root, '.content, .idle, .empty') &&
          !hasVisible(root, 'time, .countdown, .queuePic, .og-loading, .loading')) {
        add(type, planetId, { endAt: null, name: '', place });
      }
    }

    for (const [type, boxIds] of Object.entries(shipBoxes)) {
      for (const boxId of boxIds) {
        const root = document.getElementById(boxId);
        if (!visible(root)) continue;
        const timer = [...root.querySelectorAll('time.countdown, time[data-end], #restTimeship2')]
          .find(node => visible(node) && !node.closest('.queue'));
        const record = shipyardObservation(root, timer, now, currentPlace, true);
        if (record) add(type, planetId, record);
        else if (!hasVisible(root, 'time, .countdown, .queuePic, .og-loading, .loading, #restTimeship2') &&
            hasVisible(root, '.content, .idle, .empty')) {
          add(type, planetId, { endAt: null, name: '', place: currentPlace });
        }
      }
    }

    // On the native Production Overview, timer classes carry the planet ID.
    for (const timer of document.querySelectorAll('.productionDetails time[data-end]')) {
      if (!visible(timer)) continue;
      const kind = [...timer.classList].map(name => /^(lfbuilding|lfresearch|building|ship_2nd|ship)(\d+)$/.exec(name)).find(Boolean);
      const type = ({ ship: 'shipyard', ship_2nd: 'shipyardExtended' })[kind?.[1]] ||
        kind?.[1] || (timer.closest('.research') ? 'research' : null);
      if (!type) continue;
      const id = kind?.[2];
      const detail = timer.closest('.productionDetails');
      if (type === 'shipyard' || type === 'shipyardExtended') {
        const record = shipyardObservation(detail, timer, now, places.get(id) || (id === planetId ? currentPlace : ''), false);
        if (record) add(type, id, record);
        continue;
      }
      const endAt = timeEnd(timer, now);
      if (endAt !== null) {
        add(type, id, { endAt, name: productionName(detail), place: places.get(id) || '', level: productionLevel(detail) });
      }
    }

    for (const technology of active) {
      const type = technologyType(technology);
      const timer = [...technology.querySelectorAll('time[data-end], .countdown[data-end]')].find(visible);
      const endAt = timeEnd(timer, now);
      if (type && endAt !== null) {
        add(type, planetId, {
          endAt, name: productionName(technology, technology), place: type === 'research' ? '' : currentPlace,
          level: productionLevel(technology, technology)
        });
      }
    }
    return records;
  }

  function stopClock () {
    clearInterval(clock);
    clock = null;
  }

  function publishQueueTimings (values, scope) {
    clearTimeout(queueExpiry);
    const prefix = keyPrefix + scope + ':';
    const timings = Object.create(null);
    const now = Date.now();
    let expiresAt = Infinity;
    for (const [key, record] of Object.entries(values)) {
      if (key.startsWith(prefix) && Number.isFinite(record?.seenAt) &&
          (record.endAt === null || Number.isFinite(record.endAt))) {
        if (record.endAt === null) {
          const expiry = record.seenAt + staleAfter;
          if (expiry <= now) continue;
          expiresAt = Math.min(expiresAt, expiry);
        }
        const queue = key.slice(prefix.length);
        const ship = queue.startsWith('shipyard');
        timings[queue] = { endAt: ship ? record.queueEndAt ?? record.endAt : record.endAt, seenAt: record.seenAt };
        if (ship && record.endAt !== null && !Number.isFinite(record.queueEndAt)) timings[queue].partial = true;
      }
    }
    if (Number.isFinite(expiresAt)) {
      queueExpiry = setTimeout(() => {
        queueTimingsPending = true;
        schedule();
      }, expiresAt - now);
    }

    // The planner runs in the page world. Expose only this account's timing data.
    const payload = JSON.stringify(timings);
    if (document.documentElement.getAttribute('data-uipp-queue-timings') !== payload) {
      document.documentElement.setAttribute('data-uipp-queue-timings', payload);
      document.dispatchEvent(new Event('uipp-queue-timings'));
    }
  }

  async function refresh () {
    if (!focused()) return;
    const playerId = numericId(meta('ogame-player-id'));
    if (!playerId) return;
    const id = ++latestRead;
    const now = Date.now();
    const scope = location.hostname + ':' + playerId;
    const universe = clean(meta('ogame-universe-name')) || location.hostname.split('.')[0];
    const panel = document.querySelector(panelSelector);
    const locale = panel?.lang || meta('ogame-language') || document.documentElement.lang || navigator.language;
    const records = {};
    const pending = new Map();
    for (const [queue, record] of readQueues(now, numericId(meta('ogame-planet-id')), planetLabels())) {
      const key = keyPrefix + scope + ':' + queue;
      const signature = JSON.stringify(record);
      if (observations.get(key)?.signature !== signature) {
        const observation = { signature };
        observations.set(key, observation);
        pending.set(key, observation);
        records[queue] = record;
      }
    }
    const changed = pending.size > 0;
    let saved = !changed;
    try {
      if (changed) {
        queueTimingsPending = true;
        await sendProductionMessage({ type: 'uipp-production-save', playerId, universe, seenAt: now, records });
        saved = true;
      }
      if ((!queueTimingsPending && (!panel || panel === renderedPanel)) || !focused() || id !== latestRead) return;
      const values = await storage.local.get(null);
      if (!focused() || id !== latestRead) return;
      publishQueueTimings(values, scope);
      queueTimingsPending = false;
      if (!panel?.isConnected) return;
      renderedPanel = panel;
      stopClock();
      const tick = render(panel, fromStorage(values).filter(record => record.scope === scope), locale);
      if (tick()) {
        clock = setInterval(() => {
          if (!focused() || !panel.isConnected || !tick()) stopClock();
        }, 1000);
      }
    } catch (error) {
      if (!saved) {
        for (const [key, observation] of pending) {
          if (observations.get(key) === observation) observations.delete(key);
        }
      }
      if (panel && focused() && id === latestRead && panel.isConnected) {
        stopClock();
        panel.textContent = language(locale).storageError;
      }
      console.warn('OGame Colony Ledger could not access production storage', error);
    }
  }

  function schedule () {
    if (!focused() || frame !== null) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      refresh();
    });
  }

  const observer = new MutationObserver(mutations => {
    if (!focused()) return;
    const relevant = mutations.some(mutation => {
      if (mutation.type === 'attributes') return mutation.target.closest(sources);
      const target = mutation.type === 'characterData' ? mutation.target.parentElement : mutation.target;
      if (target?.closest(legacyTimers)) return true;
      if (mutation.type === 'characterData') return false;
      return [...mutation.addedNodes, ...mutation.removedNodes].some(node => node.nodeType === Node.ELEMENT_NODE &&
        (node.matches(sources + ', ' + panelSelector) || node.querySelector(sources + ', ' + panelSelector) ||
          target?.closest(sources)));
    });
    if (relevant) schedule();
  });

  function pause () {
    watching = false;
    observer.disconnect();
    cancelAnimationFrame(frame);
    frame = null;
    stopClock();
    clearTimeout(queueExpiry);
  }

  function syncFocus () {
    if (!focused()) {
      pause();
    } else if (!watching) {
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['data-end', 'data-status', 'data-value']
      });
      watching = true;
      queueTimingsPending = true;
      schedule();
    }
  }

  window.addEventListener('focus', syncFocus);
  window.addEventListener('blur', pause);
  window.addEventListener('pageshow', syncFocus);
  window.addEventListener('pagehide', pause);
  document.addEventListener('visibilitychange', syncFocus);
  storage.onChanged.addListener((changes, area) => {
    const playerId = numericId(meta('ogame-player-id'));
    const prefix = keyPrefix + location.hostname + ':' + playerId + ':';
    if (area !== 'local' || !playerId || !Object.keys(changes).some(key => key.startsWith(prefix))) return;
    queueTimingsPending = true;
    schedule();
  });
  document.addEventListener('click', async event => {
    if (!event.isTrusted) return;
    const resetButton = event.target.closest?.('[data-uipp-production-reset]');
    const settings = resetButton?.closest('.uiEnhancementWindow');
    const playerId = numericId(meta('ogame-player-id'));
    if (!playerId || !settings?.querySelector('#reset-all:checked')) return;
    const status = settings.querySelector('[data-uipp-reset-status]');
    try {
      await sendProductionMessage({ type: 'uipp-production-reset', playerId });
      if (status) status.textContent = status.dataset.success;
    } catch (error) {
      if (status) status.textContent = status.dataset.failure;
      console.warn('OGame Colony Ledger could not reset production storage', error);
    }
  }, true);
  syncFocus();
})();
