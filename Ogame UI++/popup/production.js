(() => {
  'use strict';

  const { language, fromStorage, render } = globalThis.uippProduction;
  const panel = document.querySelector('#production');
  const locale = browser.i18n.getUILanguage();
  document.documentElement.lang = locale;
  browser.storage.local.get(null).then(values => {
    const records = fromStorage(values);
    const latest = records.reduce((last, record) => !last || record.seenAt > last.seenAt ? record : last, null);
    if (latest) {
      const universe = document.querySelector('#universe');
      universe.textContent = latest.universe;
      universe.hidden = false;
    }
    render(panel, records.filter(record => record.scope === latest?.scope), locale, false);
  }).catch(() => {
    panel.textContent = language(locale).storageError;
  });
})();
