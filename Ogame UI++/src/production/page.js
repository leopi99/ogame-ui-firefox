(() => {
  'use strict';

  const { keyPrefix, language, fromStorage, render } = globalThis.uippProduction;
  const panelSelector = '[data-uipp-production]';
  const boxes = {
    building: ['productionboxbuildingcomponent', 'buildingCountdown'],
    research: ['productionboxresearchcomponent', 'researchCountdown'],
    lfbuilding: ['productionboxlfbuildingcomponent', 'lfbuildingCountdown'],
    lfresearch: ['productionboxlfresearchcomponent', 'lfresearchCountdown']
  };
  const sources = [...Object.values(boxes).flat().map(id => '#' + id),
    '.productionDetails', '.technology[data-technology]'].join(', ');
  const technologySelector = '.technology[data-status="active"][data-technology]';
  const signatures = new Map();
  let watching = false;
  let frame = null;
  let clock = null;
  let latestRead = 0;
  let refreshSeenAt = false;
  let queueTimingsPending = true;
  let pendingWrite = Promise.resolve();

  const focused = () => document.visibilityState === 'visible' && document.hasFocus();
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
    const parts = /^(?:(\d+):)?([0-5]?\d):([0-5]\d)$/.exec(clean(timer?.textContent));
    if (!parts) return null;
    const seconds = Number(parts[1] || 0) * 3600 + Number(parts[2]) * 60 + Number(parts[3]);
    return Number.isFinite(seconds) ? Math.floor(now / 1000) * 1000 + seconds * 1000 : null;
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

    // On the native Production Overview, timer classes carry the planet ID.
    for (const timer of document.querySelectorAll('.productionDetails time[data-end]')) {
      if (!visible(timer)) continue;
      const kind = [...timer.classList].map(name => /^(lfbuilding|lfresearch|building)(\d+)$/.exec(name)).find(Boolean);
      const type = kind?.[1] || (timer.closest('.research') ? 'research' : null);
      if (!type) continue;
      const id = kind?.[2];
      const endAt = timeEnd(timer, now);
      if (endAt !== null) {
        const detail = timer.closest('.productionDetails');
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
    const prefix = keyPrefix + scope + ':';
    const timings = Object.create(null);
    for (const [key, record] of Object.entries(values)) {
      if (key.startsWith(prefix) && Number.isFinite(record?.seenAt) &&
          (record.endAt === null || Number.isFinite(record.endAt))) {
        timings[key.slice(prefix.length)] = { endAt: record.endAt, seenAt: record.seenAt };
      }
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
    const writes = {};
    const nextSignatures = new Map();
    for (const [queue, record] of readQueues(now, numericId(meta('ogame-planet-id')), planetLabels())) {
      const key = keyPrefix + scope + ':' + queue;
      const signature = JSON.stringify(record);
      if (signatures.get(key) !== signature || refreshSeenAt) {
        writes[key] = { ...record, scope, universe, seenAt: now };
        nextSignatures.set(key, signature);
      }
    }
    refreshSeenAt = false;
    try {
      if (Object.keys(writes).length) {
        queueTimingsPending = true;
        const write = pendingWrite.then(() => browser.storage.local.set(writes));
        pendingWrite = write.catch(() => {});
        await write;
        for (const [key, signature] of nextSignatures) signatures.set(key, signature);
      } else if (queueTimingsPending) {
        await pendingWrite;
      }
      if ((!panel && !queueTimingsPending) || !focused() || id !== latestRead) return;
      const values = await browser.storage.local.get(null);
      if (!focused() || id !== latestRead) return;
      publishQueueTimings(values, scope);
      queueTimingsPending = false;
      if (!panel?.isConnected) return;
      stopClock();
      const tick = render(panel, fromStorage(values).filter(record => record.scope === scope), locale);
      if (tick()) {
        clock = setInterval(() => {
          if (!focused() || !panel.isConnected || !tick()) stopClock();
        }, 1000);
      }
    } catch (error) {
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
      return [...mutation.addedNodes, ...mutation.removedNodes].some(node => node.nodeType === Node.ELEMENT_NODE &&
        (node.matches(sources + ', ' + panelSelector) || node.querySelector(sources + ', ' + panelSelector) ||
          mutation.target.closest(sources)));
    });
    if (relevant) schedule();
  });

  function pause () {
    watching = false;
    observer.disconnect();
    cancelAnimationFrame(frame);
    frame = null;
    stopClock();
  }

  function syncFocus () {
    if (!focused()) {
      pause();
    } else if (!watching) {
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['data-end', 'data-status']
      });
      watching = true;
      refreshSeenAt = true;
      queueTimingsPending = true;
      schedule();
    }
  }

  window.addEventListener('focus', syncFocus);
  window.addEventListener('blur', pause);
  window.addEventListener('pageshow', syncFocus);
  window.addEventListener('pagehide', pause);
  document.addEventListener('visibilitychange', syncFocus);
  syncFocus();
})();
