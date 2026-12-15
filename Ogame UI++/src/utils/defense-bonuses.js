(() => {
  'use strict';

  function percentage (value) {
    const text = value.trim().replace('−', '-');
    if (/^[-–—]$/.test(text)) return 0;
    const match = text.match(/([+-]?\d+(?:[.,]\d+)?)\s*%/);
    return match ? Number(match[1].replace(',', '.')) : null;
  }

  function capture () {
    if (new URLSearchParams(location.search).get('component') !== 'lfbonuses') return;

    function read () {
      const units = {};
      for (const row of document.querySelectorAll('bonus-item-content-holder > [data-toggable]')) {
        const key = row.dataset.toggable.replace(/subcategory/g, '');
        const id = key.match(/^(?:Defenses)?(40[1-8])(?:Defenses)?$/i)?.[1];
        if (!id) continue;
        const values = [...row.querySelectorAll('bonus-item')].map(item => percentage(item.innerText || item.textContent));
        if (values.length !== 3 || values.every(value => value === null)) continue;
        const [hull, shield, attack] = values;
        units[id] = { hull, shield, attack };
      }
      if (!Object.keys(units).length) return false;
      window.config.lifeformDefense = { seenAt: Date.now(), units };
      window._saveConfig();
      return true;
    }

    if (read()) return;
    const observer = new MutationObserver(() => { if (read()) observer.disconnect(); });
    observer.observe(document.querySelector('#pageContent') || document.body, { childList: true, subtree: true });
    window.addEventListener('pagehide', () => observer.disconnect(), { once: true });
  }

  window.uipp_captureDefenseBonuses = capture;
})();
