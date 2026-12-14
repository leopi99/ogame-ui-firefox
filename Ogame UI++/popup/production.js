(() => {
  'use strict';

  const { language, fromStorage, render, dateLabel, staleAfter } = globalThis.uippProduction;
  const panel = document.querySelector('#production');
  const picker = document.querySelector('#universe-picker');
  const select = document.querySelector('#universe');
  const snapshot = document.querySelector('#snapshot');
  const locale = browser.i18n.getUILanguage();
  const t = language(locale);
  const preference = 'uipp-production-scope';
  document.documentElement.lang = locale;
  picker.querySelector('label').textContent = t.universe;

  browser.storage.local.get(null).then(values => {
    const scopes = new Map();
    for (const record of fromStorage(values)) {
      if (!record.scope || !Number.isFinite(record.seenAt)) continue;
      if (!scopes.has(record.scope)) scopes.set(record.scope, []);
      scopes.get(record.scope).push(record);
    }

    const choices = [...scopes].map(([scope, records]) => ({
      scope, latest: records.reduce((a, b) => a.seenAt >= b.seenAt ? a : b)
    })).sort((a, b) => b.latest.seenAt - a.latest.seenAt);
    for (const { scope, latest } of choices) {
      const universe = latest.universe || scope;
      const duplicate = choices.some(choice => choice.scope !== scope && choice.latest.universe === universe);
      select.add(new Option(duplicate ? universe + ' · ' + scope : universe, scope));
    }
    const saved = localStorage.getItem(preference);
    if (scopes.has(saved)) select.value = saved;
    picker.hidden = choices.length < 2;
    let activeCount;
    let tick;

    function update () {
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
    }

    select.addEventListener('change', () => {
      localStorage.setItem(preference, select.value);
      activeCount = undefined;
      update();
    });
    update();
    if (choices.length) {
      const timer = setInterval(update, 1000);
      window.addEventListener('pagehide', () => clearInterval(timer), { once: true });
    }
  }).catch(() => {
    panel.textContent = t.storageError;
  });
})();
