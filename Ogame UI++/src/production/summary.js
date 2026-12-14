(() => {
  'use strict';

  const keyPrefix = 'production:';
  const strings = {
    it: {
      title: 'Costruzioni e ricerche',
      waiting: 'Apri la pagina Riepilogo o Panoramica produzione di OGame per leggere i lavori visibili.',
      storageError: 'Impossibile leggere il riepilogo salvato.',
      building: 'Costruzione',
      research: 'Ricerca',
      lfbuilding: 'Costruzione forma di vita',
      lfresearch: 'Ricerca forma di vita',
      observed: 'Ultima lettura',
      finish: 'Fine prevista',
      level: 'Livello',
      idle: 'Vuota all’ultima lettura',
      expired: 'Orario previsto trascorso',
      next: 'Prima fine prevista',
      day: 'g'
    },
    en: {
      title: 'Construction and research',
      waiting: 'Open OGame’s Overview or Production Overview to read the visible jobs.',
      storageError: 'Could not read the saved summary.',
      building: 'Construction',
      research: 'Research',
      lfbuilding: 'Lifeform construction',
      lfresearch: 'Lifeform research',
      observed: 'Last seen',
      finish: 'Expected finish',
      level: 'Level',
      idle: 'Empty when last seen',
      expired: 'Expected finish has passed',
      next: 'Next expected finish',
      day: 'd'
    }
  };

  function language (locale) {
    return strings[String(locale).toLowerCase().split(/[-_]/)[0]] || strings.en;
  }

  function node (tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function dateLabel (timestamp, locale) {
    const date = new Date(timestamp);
    try {
      return date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
    } catch {
      return date.toLocaleString();
    }
  }

  function remaining (milliseconds, t) {
    const seconds = Math.ceil(milliseconds / 1000);
    const days = Math.floor(seconds / 86400);
    const hours = String(Math.floor(seconds / 3600) % 24).padStart(2, '0');
    const minutes = String(Math.floor(seconds / 60) % 60).padStart(2, '0');
    const rest = String(seconds % 60).padStart(2, '0');
    return (days ? days + t.day + ' ' : '') + hours + ':' + minutes + ':' + rest;
  }

  function fromStorage (values) {
    return Object.entries(values).filter(([key, record]) => key.startsWith(keyPrefix) && record)
      .map(([, record]) => record);
  }

  function render (container, records, locale, showCountdown) {
    const t = language(locale);
    container.replaceChildren(node('h2', t.title, 'uipp-production-heading'));
    if (!records.length) {
      container.append(node('p', t.waiting, 'uipp-production-note'));
      return () => false;
    }

    const entries = records.slice().sort((a, b) =>
      (a.endAt ?? Infinity) - (b.endAt ?? Infinity) || b.seenAt - a.seenAt
    );
    const list = node('ul', '', 'uipp-production-list');
    const countdowns = [];
    for (const record of entries) {
      const item = node('li', '', 'uipp-production-item');
      const heading = node('div', '', 'uipp-production-row');
      const type = t[record.type] || '';
      heading.append(node('strong', record.name || type));
      item.append(heading);
      item.append(node('p', [record.name && type, record.level && t.level + ' ' + record.level, record.place]
        .filter(Boolean).join(' · '), 'uipp-production-note'));
      if (record.endAt === null) {
        item.append(node('p', t.idle, 'uipp-production-time'));
      } else {
        item.append(node('p', t.finish + ' ' + dateLabel(record.endAt, locale), 'uipp-production-time'));
        if (showCountdown) {
          const clock = node('span', '', 'uipp-production-clock');
          heading.append(clock);
          countdowns.push({ endAt: record.endAt, clock, item });
        }
      }
      item.append(node('p', t.observed + ' ' + dateLabel(record.seenAt, locale), 'uipp-production-note'));
      list.append(item);
    }
    container.append(list);

    // A view-only clock based on the saved end time. It does not read the game.
    function tick () {
      const now = Date.now();
      const next = countdowns.find(entry => entry.endAt > now);
      for (const entry of countdowns) {
        const left = entry.endAt - now;
        const text = (entry === next ? t.next + ' · ' : '') + (left > 0 ? remaining(left, t) : t.expired);
        if (entry.clock.textContent !== text) entry.clock.textContent = text;
        entry.item.classList.toggle('uipp-production-next', entry === next);
      }
      return Boolean(next);
    }
    return tick;
  }

  globalThis.uippProduction = { keyPrefix, language, fromStorage, render };
})();
