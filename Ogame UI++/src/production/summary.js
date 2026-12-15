(() => {
  'use strict';

  const keyPrefix = 'production:';
  const staleAfter = 15 * 60 * 1000;
  const strings = {
    it: {
      active: 'In corso',
      universe: 'Universo',
      stale: 'Rilevazione non recente',
      title: 'Costruzioni e ricerche',
      waiting: 'Apri la pagina Riepilogo o Panoramica produzione di OGame per leggere i lavori visibili.',
      noActive: 'Nessuna costruzione o ricerca in corso secondo l’ultima lettura.',
      storageError: 'Impossibile leggere il riepilogo salvato.',
      building: 'Costruzione',
      research: 'Ricerca',
      lfbuilding: 'Costruzione forma di vita',
      lfresearch: 'Ricerca forma di vita',
      shipyard: 'Cantiere spaziale',
      shipyardExtended: 'Cantiere aggiuntivo',
      units: 'Unità rimanenti',
      batchEnd: 'Fine lotto',
      queueEnd: 'Fine coda',
      observed: 'Ultima lettura',
      finish: 'Fine prevista',
      level: 'Livello',
      idle: 'Vuota all’ultima lettura',
      expired: 'Orario previsto trascorso',
      next: 'Prima fine prevista',
      day: 'g'
    },
    en: {
      active: 'In progress',
      universe: 'Universe',
      stale: 'Stale snapshot',
      title: 'Construction and research',
      waiting: 'Open OGame’s Overview or Production Overview to read the visible jobs.',
      noActive: 'No construction or research in progress based on the last snapshot.',
      storageError: 'Could not read the saved summary.',
      building: 'Construction',
      research: 'Research',
      lfbuilding: 'Lifeform construction',
      lfresearch: 'Lifeform research',
      shipyard: 'Shipyard',
      shipyardExtended: 'Additional shipyard',
      units: 'Units remaining',
      batchEnd: 'Batch ends',
      queueEnd: 'Queue ends',
      observed: 'Last seen',
      finish: 'Expected finish',
      level: 'Level',
      idle: 'Empty when last seen',
      expired: 'Expected finish has passed',
      next: 'Next expected finish',
      day: 'd'
    },
    fr: {
      active: 'En cours',
      universe: 'Univers',
      stale: 'Relevé ancien',
      title: 'Constructions et recherches',
      waiting: 'Ouvrez la Vue générale ou l’Aperçu de la production dans OGame pour consulter les travaux visibles.',
      noActive: 'Aucune construction ni recherche en cours lors du dernier relevé.',
      storageError: 'Impossible de lire le récapitulatif enregistré.',
      building: 'Construction',
      research: 'Recherche',
      lfbuilding: 'Construction de forme de vie',
      lfresearch: 'Recherche de forme de vie',
      shipyard: 'Chantier spatial',
      shipyardExtended: 'Chantier supplémentaire',
      units: 'Unités restantes',
      batchEnd: 'Fin du lot',
      queueEnd: 'Fin de la file',
      observed: 'Dernier relevé',
      finish: 'Fin prévue',
      level: 'Niveau',
      idle: 'File vide lors du dernier relevé',
      expired: 'Heure de fin prévue dépassée',
      next: 'Prochaine fin prévue',
      day: 'j'
    },
    de: {
      active: 'In Arbeit',
      universe: 'Universum',
      stale: 'Veralteter Stand',
      title: 'Bau und Forschung',
      waiting: 'Öffne in OGame die Übersicht oder die Produktionsübersicht, um die sichtbaren Aufträge zu erfassen.',
      noActive: 'Beim letzten Abruf waren keine Bau- oder Forschungsaufträge in Arbeit.',
      storageError: 'Die gespeicherte Übersicht konnte nicht gelesen werden.',
      building: 'Bau',
      research: 'Forschung',
      lfbuilding: 'Lebensformenbau',
      lfresearch: 'Lebensformenforschung',
      shipyard: 'Raumschiffwerft',
      shipyardExtended: 'Zusätzliche Werft',
      units: 'Verbleibende Einheiten',
      batchEnd: 'Auftragsende',
      queueEnd: 'Warteschlangenende',
      observed: 'Zuletzt erfasst',
      finish: 'Voraussichtliches Ende',
      level: 'Stufe',
      idle: 'Warteschlange beim letzten Abruf leer',
      expired: 'Voraussichtlicher Endzeitpunkt überschritten',
      next: 'Nächster voraussichtlicher Abschluss',
      day: 'T'
    },
    es: {
      active: 'En curso',
      universe: 'Universo',
      stale: 'Lectura antigua',
      title: 'Construcciones e investigaciones',
      waiting: 'Abre la Visión general o el Resumen de producción de OGame para consultar los trabajos visibles.',
      noActive: 'Según la última lectura, no hay construcciones ni investigaciones en curso.',
      storageError: 'No se pudo leer el resumen guardado.',
      building: 'Construcción',
      research: 'Investigación',
      lfbuilding: 'Construcción de formas de vida',
      lfresearch: 'Investigación de formas de vida',
      shipyard: 'Hangar',
      shipyardExtended: 'Hangar adicional',
      units: 'Unidades restantes',
      batchEnd: 'Fin del lote',
      queueEnd: 'Fin de la cola',
      observed: 'Última lectura',
      finish: 'Fin previsto',
      level: 'Nivel',
      idle: 'Cola vacía en la última lectura',
      expired: 'Ha pasado la hora de finalización prevista',
      next: 'Próximo fin previsto',
      day: 'd'
    },
    tr: {
      active: 'Devam eden',
      universe: 'Evren',
      stale: 'Eski kayıt',
      title: 'İnşaat ve araştırma',
      waiting: 'Görünen işleri kaydetmek için OGame’de Genel Bakış veya Üretim Özeti sayfasını açın.',
      noActive: 'Son kontrole göre devam eden inşaat veya araştırma yok.',
      storageError: 'Kaydedilen özet okunamadı.',
      building: 'İnşaat',
      research: 'Araştırma',
      lfbuilding: 'Yaşam formu inşaatı',
      lfresearch: 'Yaşam formu araştırması',
      shipyard: 'Tersane',
      shipyardExtended: 'Ek tersane',
      units: 'Kalan birim',
      batchEnd: 'Parti bitişi',
      queueEnd: 'Kuyruk bitişi',
      observed: 'Son kontrol',
      finish: 'Tahmini bitiş',
      level: 'Seviye',
      idle: 'Son kontrolde sıra boştu',
      expired: 'Tahmini bitiş zamanı geçti',
      next: 'İlk tamamlanacak iş',
      day: 'g'
    },
    pl: {
      active: 'W toku',
      universe: 'Uniwersum',
      stale: 'Nieaktualny odczyt',
      title: 'Budowa i badania',
      waiting: 'Otwórz Podgląd lub Przegląd produkcji w OGame, aby odczytać widoczne zadania.',
      noActive: 'Według ostatniego odczytu nie trwa żadna budowa ani badanie.',
      storageError: 'Nie udało się odczytać zapisanego podsumowania.',
      building: 'Budowa',
      research: 'Badania',
      lfbuilding: 'Budowa form życia',
      lfresearch: 'Badania form życia',
      shipyard: 'Stocznia',
      shipyardExtended: 'Dodatkowa stocznia',
      units: 'Pozostałe jednostki',
      batchEnd: 'Koniec partii',
      queueEnd: 'Koniec kolejki',
      observed: 'Ostatni odczyt',
      finish: 'Przewidywane zakończenie',
      level: 'Poziom',
      idle: 'Kolejka była pusta podczas ostatniego odczytu',
      expired: 'Przewidywany termin zakończenia minął',
      next: 'Najbliższe przewidywane zakończenie',
      day: 'd'
    }
  };

  function language (locale) {
    const code = String(locale).toLowerCase().split(/[-_]/)[0];
    return Object.prototype.hasOwnProperty.call(strings, code) ? strings[code] : strings.en;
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

  function activeUntil (record) {
    return Number.isFinite(record.queueEndAt) && record.queueEndAt >= record.endAt ? record.queueEndAt : record.endAt;
  }

  function render (container, records, locale, emptyMessage, { showStale = false } = {}) {
    const t = language(locale);
    const formatQuantity = new Intl.NumberFormat(locale);
    const header = node('div', '', 'uipp-production-header');
    header.append(node('h2', t.title, 'uipp-production-heading'));
    container.replaceChildren(header);
    if (!records.length) {
      container.append(node('p', emptyMessage || t.waiting, 'uipp-production-note'));
      return () => false;
    }
    const active = node('span', '', 'uipp-production-count');
    header.append(active);

    const entries = records.slice().sort((a, b) =>
      (a.endAt ?? Infinity) - (b.endAt ?? Infinity) || b.seenAt - a.seenAt
    );
    const list = node('ul', '', 'uipp-production-list');
    const countdowns = [];
    const observations = [];
    for (const record of entries) {
      const item = node('li', '', 'uipp-production-item');
      const nextLabel = node('span', '', 'uipp-production-next-label');
      item.append(nextLabel);
      const heading = node('div', '', 'uipp-production-row');
      const type = t[record.type] || '';
      const name = node('strong', record.name || type);
      heading.append(name);
      item.append(heading);
      const ship = record.type === 'shipyard' || record.type === 'shipyardExtended';
      const batch = [record.name && type, ship && record.quantity && t.units + ' ' +
        formatQuantity.format(record.quantity), record.level && t.level + ' ' + record.level, record.place]
        .filter(Boolean).join(' · ');
      const details = node('p', batch, 'uipp-production-note');
      item.append(details);
      if (record.endAt === null) {
        item.append(node('p', t.idle, 'uipp-production-time'));
        item.classList.add('uipp-production-quiet');
      } else {
        const until = activeUntil(record);
        const label = ship ? (record.queueEndAt === record.endAt ? t.queueEnd : t.batchEnd) : t.finish;
        const finishLabel = node('p', label + ' ' + dateLabel(record.endAt, locale), 'uipp-production-time');
        item.append(finishLabel);
        const clock = node('span', '', 'uipp-production-clock');
        heading.append(clock);
        const queueClock = until > record.endAt ? node('p', '', 'uipp-production-time') : null;
        if (queueClock) item.append(queueClock);
        const queueLabel = queueClock ? t.queueEnd + ' ' + dateLabel(until, locale) : '';
        countdowns.push({ endAt: record.endAt, until, clock, item, nextLabel, queueClock, queueLabel,
          finishLabel, type, name, details, place: record.place });
      }
      const observed = t.observed + ' ' + dateLabel(record.seenAt, locale);
      const note = node('p', observed, 'uipp-production-note');
      if (showStale) observations.push({ note, observed, seenAt: record.seenAt });
      item.append(note);
      list.append(item);
    }
    container.append(list);

    // A view-only clock based on the saved end time. It does not read the game.
    function tick (now = Date.now()) {
      for (const { note, observed, seenAt } of observations) {
        const stale = now - seenAt >= staleAfter;
        const text = stale ? observed + ' · ' + t.stale : observed;
        if (note.textContent !== text) note.textContent = text;
        note.classList.toggle('uipp-production-stale', stale);
      }
      const nextEnd = entry => entry.endAt > now ? entry.endAt : entry.until;
      const running = countdowns.filter(entry => entry.until > now).sort((a, b) => nextEnd(a) - nextEnd(b));
      const count = t.active + ' · ' + running.length;
      if (active.textContent !== count) active.textContent = count;
      const next = running[0];
      for (const entry of countdowns) {
        const batchEnded = entry.queueClock && entry.endAt <= now;
        const left = (batchEnded ? entry.until : entry.endAt) - now;
        const text = left > 0 ? remaining(left, t) : t.expired;
        if (entry.clock.textContent !== text) entry.clock.textContent = text;
        if (entry.queueClock) {
          const queue = entry.queueLabel +
            (entry.until > now && !batchEnded ? ' · ' + remaining(entry.until - now, t) : '');
          if (entry.queueClock.textContent !== queue) entry.queueClock.textContent = queue;
          entry.finishLabel.hidden = Boolean(batchEnded);
          if (batchEnded && entry.name.textContent !== entry.type) {
            entry.name.textContent = entry.type;
            entry.details.textContent = entry.place || '';
          }
        }
        const hint = entry === next ? t.next : '';
        if (entry.nextLabel.textContent !== hint) entry.nextLabel.textContent = hint;
        entry.item.classList.toggle('uipp-production-next', entry === next);
        entry.item.classList.toggle('uipp-production-quiet', left <= 0);
      }
      return Boolean(next);
    }
    return tick;
  }

  globalThis.uippProduction = { keyPrefix, language, fromStorage, render, dateLabel, staleAfter, activeUntil };
})();
