(() => {
  'use strict';

  const { i18n, storage } = globalThis.browser ?? globalThis.chrome;
  const { keyPrefix, language, fromStorage, render, dateLabel, staleAfter } = globalThis.uippProduction;
  const panel = document.querySelector('#production');
  const picker = document.querySelector('#universe-picker');
  const select = document.querySelector('#universe');
  const snapshot = document.querySelector('#snapshot');
  const locale = i18n.getUILanguage();
  const t = language(locale);
  const preference = 'uipp-production-scope';
  document.documentElement.lang = locale;
  picker.querySelector('label').textContent = t.universe;

  let update;
  let latestLoad = 0;

  async function load () {
    const id = ++latestLoad;
    try {
      const values = await storage.local.get(null);
      if (id !== latestLoad) return;
      renderSnapshot(values);
    } catch {
      if (id !== latestLoad) return;
      update = null;
      panel.textContent = t.storageError;
    }
  }

  function renderSnapshot (values) {
    const scopes = new Map();
    for (const record of fromStorage(values)) {
      if (!record.scope || !Number.isFinite(record.seenAt)) continue;
      if (!scopes.has(record.scope)) scopes.set(record.scope, []);
      scopes.get(record.scope).push(record);
    }

    const choices = [...scopes].map(([scope, records]) => ({
      scope, latest: records.reduce((a, b) => a.seenAt >= b.seenAt ? a : b)
    })).sort((a, b) => b.latest.seenAt - a.latest.seenAt);
    const saved = select.value || localStorage.getItem(preference);
    select.replaceChildren();
    for (const { scope, latest } of choices) {
      const universe = latest.universe || scope;
      const duplicate = choices.some(choice => choice.scope !== scope && choice.latest.universe === universe);
      select.add(new Option(duplicate ? universe + ' · ' + scope : universe, scope));
    }
    if (scopes.has(saved)) select.value = saved;
    picker.hidden = choices.length < 2;
    let activeCount;
    let tick;

    update = () => {
      const now = Date.now();
      const records = scopes.get(select.value) || [];
      const active = records.filter(record => Number.isFinite(record.endAt) && record.endAt > now);
      const latest = choices.find(choice => choice.scope === select.value)?.latest;
      if (latest) {
        const stale = now - latest.seenAt >= staleAfter;
        const text = [picker.hidden && latest.universe, t.observed + ' ' + dateLabel(latest.seenAt, locale),
          stale && t.stale].filter(Boolean).join(' · ');
        if (snapshot.textContent !== text) snapshot.textContent = text;
        snapshot.classList.toggle('uipp-production-stale', stale);
      }
      snapshot.hidden = !latest;
      if (active.length !== activeCount) {
        activeCount = active.length;
        tick = render(panel, active, locale, latest ? t.noActive : t.waiting, { showStale: true });
      }
      tick(now);
    };
    select.onchange = () => {
      localStorage.setItem(preference, select.value);
      activeCount = undefined;
      update();
    };
    update();
  }

  function storageChanged (changes, area) {
    if (area === 'local' && Object.keys(changes).some(key => key.startsWith(keyPrefix))) load();
  }
  storage.onChanged.addListener(storageChanged);
  const timer = setInterval(() => update?.(), 1000);
  window.addEventListener('pagehide', () => {
    clearInterval(timer);
    storage.onChanged.removeListener(storageChanged);
  }, { once: true });
  load();
})();
