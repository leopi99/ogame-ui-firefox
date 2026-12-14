var fn = function () {
  'use strict';

  window._addTabIdlePlayers = function _addTabIdlePlayers () {
    var $entry = $('<li class="idles enhanced"><span class="menu_icon"><div class="menuImage galaxy"></div></span><a class="menubutton" href="#" accesskey="" target="_self" ><span class="textlabel enhancement" data-uipp-menu-label="MENU_NEIGHBOURS_INACTIVE">' + window._translate('MENU_NEIGHBOURS_INACTIVE') + '</span></a></li>');

    $('#menuTable').append($entry);

    $entry.click(async function (event) {
      event.preventDefault();
      var $wrapper = window._onMenuClick('idles');
      if (!$wrapper) return;

      var $status = $('<p class="uipp-production-note" role="status">').text(window._translate('IDLES_LOADING'));
      $wrapper.append($status);
      window._insertHtml($wrapper);
      var snapshot = await window._loadNearbyIdles();
      if (!$wrapper[0].isConnected) return;
      var stamp = Number(snapshot.seenAt);
      var messages = [];
      if (Number.isFinite(stamp) && stamp > 0) {
        messages.push(window._translate('IDLES_UPDATED') + ' · ' + new Date(stamp).toLocaleString(window._getUippLanguage()));
      }
      if (snapshot.failed) messages.push(window._translate('IDLES_API_ERROR'));
      $status.text(messages.join(' · '));
      showPlayers($wrapper, snapshot);
    });

    function showPlayers ($wrapper, snapshot) {
      var myCoords = window._getCurrentPlanetCoordinates().map(Number);
      var speed = 7500 * (1 + 0.1 * (Number(window.config.combustionDrive) || 0));
      var idles = snapshot.rows.map(function (row) {
        var distance = window.uipp_getDistance(row.coords, myCoords, snapshot.universe);
        var flightTime = window.uipp_getFlightTime(speed, distance, snapshot.universe) * 2;
        return { ...row, flightTime };
      });

      var $table = $([
        '<table class="uipp-table uipp-idles-table">',
        '<thead id="highscoreContent">',
        '<tr>',
        '<th>' + window._translate('COORDINATES') + '</th>',
        '<th class="uipp-idles-trip" scope="col" title="' + window._translate('IDLES_FLIGHT_HELP') + '">' +
          window._translate('IDLES_ROUND_TRIP') + '</th>',
        '<th scope="col" aria-label="' + window._translate('IDLES_ECONOMY_POINTS') + '"><span class="navButton uipp-score" id="economy"></span></th>',
        '<th scope="col" aria-label="' + window._translate('IDLES_MILITARY_POINTS') + '"><span class="navButton uipp-score" id="fleet"></span></th>',
        '<th>' + window._translate('PLAYER') + '</th>',
        '<th>' + window._translate('NOTE') + '</th>',
        '<th>' + window._translate('ACTIONS') + '</th>',
        '</tr>',
        '</thead>',
        '<tbody></tbody>',
        '</table>'
      ].join(''));
      var tbody = '';
      idles.forEach(function (idle) {
        var tr = '<tr id="planet_' + idle.coords[0] + '_' + idle.coords[1] + '_' + idle.coords[2] + '"  data-filter-flight-time="' + idle.flightTime + '" data-filter-economy-score="' + idle.economyScore + '" data-filter-military-score="' + idle.militaryScore + '">';

        var td = '';
        td += '<td><a href="/game/index.php?page=ingame&component=galaxy&galaxy=' + idle.coords[0] + '&system=' + idle.coords[1] + '&position=' + idle.coords[2] + '">[' + idle.coords.join(':') + ']</a></td>';
        td += '<td style="white-space:nowrap" data-value="' + idle.flightTime + '">' + (Number.isFinite(idle.flightTime) ? window._time(idle.flightTime) : '—') + '</td>';
        td += '<td data-value="' + idle.economyScore + '"><a class="tooltip js_hideTipOnMobile" href="?page=highscore&searchRelId=' + idle.id + '&category=1&type=1" title="' + window._translate('ECONOMY_SCORE_LONG', {
          noBold: true,
          scoreEco: idle.economyScore
        }) + '">' + (idle.economyScore == null ? '—' : window.uipp_scoreHumanReadable(idle.economyScore)) + '</a></td>';
        td += '<td class="tooltip js_hideTipOnMobile" data-value="' + idle.militaryScore + '" title="' + window._translate('MILITARY_SCORE_LONG', {
          noBold: true,
          scoreMilitary: idle.militaryScore,
          ships: (idle.ships ? idle.ships : '0')
        }) + '" style="white-space: nowrap"><a href="?page=highscore&searchRelId=' + idle.id + '&category=1&type=3">' + (idle.militaryScore == null ? '—' : window.uipp_scoreHumanReadable(idle.militaryScore)) +
          (idle.ships == null ? '' : ' (' + window.uipp_scoreHumanReadable(idle.ships) + ')') + '</a></td>';
        td += '<td class="tooltip js_hideTipOnMobile" title="' + window._escapeUippHtml(idle.name) + '">' + window._escapeUippHtml(idle.name) + '</td>';
        td += '<td style="width: 260px"><input value="' + window._escapeUippHtml(window.config.planetNotes?.[idle.coords.join(':')]) + '" onkeyup="_editNote(' + idle.coords[0] + ',' + idle.coords[1] + ',' + idle.coords[2] + ',this.value);return false;" style="width:96.5%;" type="text"/></td>';
        td += '<td>' +
          '<a href="javascript:void(0);" onclick="_toggleIgnorePlanet(' + idle.coords[0] + ',' + idle.coords[1] + ',' + idle.coords[2] + ')"><span class="icon icon_against"></span></a>&nbsp;' +
          '<a href="?page=fleet1&galaxy=' + idle.coords[0] + '&system=' + idle.coords[1] + '&position=' + idle.coords[2] + '&type=1&mission=1" ' +
          'onclick="$(this).find(\'.icon\').removeClass(\'icon_fastforward\').addClass(\'icon_checkmark\');" ' +
          'target="_blank"><span class="icon icon_fastforward"></span></a></td>';
        tr += td + '</tr>';
        if (window.config && window.config.ignoredPlanets && window.config.ignoredPlanets[idle.coords[0] + ':' + idle.coords[1] + ':' + idle.coords[2]]) {
          tr = $(tr).addClass('ignore').wrapAll('<div>').parent().html();
        }

        tbody += tr;
      });
      $table.find('tbody').append(tbody);

      $wrapper.append(buildFilters($table[0]));
      $wrapper.append($table);


      if (idles.length === 0) {
        $wrapper.append($('<div style="text-align: center; font-size: 16px; padding-top: 1em;">')
          .text(window._translate('NO_IDLE_PLAYERS')));
      } else {
        $.tablesorter.addParser({
          id: 'attr-data-value',
          is: function () { return false; },
          type: 'numeric',
          format: function (s, table, cell) {
            return Number($(cell).attr('data-value') || '0');
          }
        });

        $.tablesorter.addParser({
          id: 'coordinate',
          is: function () { return false; },
          type: 'numeric',
          format: function (s, table, cell) {
            var coordinates = $(cell).text().replace('[', '').replace(']', '').split(':').map(Number);
            return coordinates[0] * 1e6 + coordinates[1] * 1e3 + coordinates[2];
          }
        });

        $.tablesorter.addParser({
          id: 'input-value',
          is: function () { return false; },
          type: 'text',
          format: function (s, table, cell) {
            var value = $(cell).find('input').attr('value');
            if (value) {
              return value;
            } else {
              return null;
            }
          }
        });

        $wrapper.find('table.uipp-table').tablesorter({
          cancelSelection: true,
          sortList: [[2, 1]],
          headers: {
            0: { sorter: 'coordinate' },
            1: { sorter: 'attr-data-value' },
            2: { sorter: 'attr-data-value' },
            3: { sorter: 'attr-data-value' },
            5: { sorter: 'input-value' }
          }
        });
      }

    }

    function buildFilters (table) {
      var t = window._translate;
      var filters = [
        ['flight-time', 'IDLES_ROUND_TRIP', 'IDLES_FLIGHT_HELP', [
          [null, 1800, '≤30m'], [null, 3600, '≤1h'], [null, 7200, '≤2h'],
          [null, 18000, '≤5h'], [null, 28800, '≤8h'], [28800, null, '≥8h']
        ]],
        ['economy-score', 'IDLES_ECONOMY_POINTS', 'IDLES_ECONOMY_HELP', [
          [0, 0, '0'], [1, null, '>0'], [100, null, '≥100'], [1000, null, '≥1k'],
          [10000, null, '≥10k'], [100000, null, '≥100k'], [1000000, null, '≥1M']
        ]],
        ['military-score', 'IDLES_MILITARY_POINTS', 'IDLES_MILITARY_HELP', [
          [0, 0, '0'], [1, null, '>0']
        ]]
      ];
      var selected = (window.config.idleFilters ||= { 'flight-time': [null, 18000], 'economy-score': [1, null] });
      var bar = document.createElement('div');
      bar.className = 'uipp-filterbar';
      var controls = [];

      for (var [key, title, help, ranges] of filters) {
        const attribute = key;
        var group = document.createElement('fieldset');
        group.className = 'uipp-filter-group';
        var legend = document.createElement('legend');
        legend.textContent = t(title);
        var description = document.createElement('p');
        description.textContent = t(help);
        var options = document.createElement('div');
        options.className = 'uipp-filter-options';
        group.append(legend, description, options);
        bar.append(group);

        for (const [min, max, label] of ranges) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'uipp-filter';
          button.textContent = label;
          button.addEventListener('click', function () {
            selected[attribute] = [min, max];
            window._saveConfig();
            applyFilters();
          });
          controls.push({ button, attribute, min, max });
          options.append(button);
        }
      }

      function applyFilters () {
        for (const { button, attribute, min, max } of controls) {
          const range = selected[attribute];
          button.setAttribute('aria-pressed', String(range?.[0] === min && range?.[1] === max));
        }
        for (const row of table.tBodies[0].rows) {
          row.hidden = filters.some(([attribute]) => {
            const range = selected[attribute];
            if (!range) return false;
            const raw = row.getAttribute('data-filter-' + attribute);
            const value = raw?.trim() ? Number(raw) : NaN;
            return !Number.isFinite(value) || value < (range[0] ?? -Infinity) || value > (range[1] ?? Infinity);
          });
        }
      }

      applyFilters();
      return bar;
    }

  };
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
