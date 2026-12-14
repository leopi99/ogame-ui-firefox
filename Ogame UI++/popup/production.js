(() => {
  'use strict';

  const { language, fromStorage, render } = globalThis.uippProduction;
  const panel = document.querySelector('#production');
  const locale = browser.i18n.getUILanguage();
  const t = language(locale);
  document.documentElement.lang = locale;
  browser.storage.local.get(null).then(values => {
    const records = fromStorage(values);
    const latest = records.reduce((last, record) => !last || record.seenAt > last.seenAt ? record : last, null);
    if (latest) {
      const universe = document.querySelector('#universe');
      universe.textContent = latest.universe;
      universe.hidden = false;
    }
    const jobs = records.filter(record => record.scope === latest?.scope && Number.isFinite(record.endAt));
    let activeCount = -1;
    let tick;

    function update () {
      const now = Date.now();
      const active = jobs.filter(record => record.endAt > now);
      if (active.length !== activeCount) {
        activeCount = active.length;
        tick = render(panel, active, locale, latest ? t.noActive : t.waiting);
      }
      return tick(now);
    }

    if (update()) {
      const timer = setInterval(() => {
        if (!update()) clearInterval(timer);
      }, 1000);
      window.addEventListener('pagehide', () => clearInterval(timer), { once: true });
    }
  }).catch(() => {
    panel.textContent = t.storageError;
  });
})();
