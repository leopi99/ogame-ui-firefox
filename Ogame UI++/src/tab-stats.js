(() => {
  'use strict';
  window._addTabStats = function _addTabStats () {
    let refreshOverviewQueues;
    document.addEventListener('uipp-queue-timings', () => refreshOverviewQueues?.());
    var $statsEntry = $('<li class="stats enhanced"><span class="menu_icon"><div class="menuImage empire"></div></span><a class="menubutton" href="#" accesskey="" target="_self"><span class="textlabel enhancement" data-uipp-menu-label="MENU_STATS">' + window._translate('MENU_STATS') + '</span></a></li>');
    $('#menuTable').append($statsEntry);
    $statsEntry.click(function () {
      refreshOverviewQueues = null;
      var $wrapper = window._onMenuClick('stats');
      if (!$wrapper) return;

      // clear decolonized planets from the list
      var planetOrder = $('#planetList .planet-koords').text();
      for (var key in window.config.my.planets) {
        if (planetOrder.indexOf(window.config.my.planets[key].coords.join(':')) === -1) {
          delete window.config.my.planets[key];
          window._saveConfig();
        }
      }


      var worth = window.uipp_getResourcesWorth();
      var statsModel = window.uipp_statsModel;

      var myPlanets = [];
      for (var coords in window.config.my.planets) {
        if (window.config.my.planets[coords].resources && !window.config.my.planets[coords].isMoon) {
          myPlanets.push(window.config.my.planets[coords]);
        }
      }

      myPlanets = myPlanets.sort(function (a, b) {
        return planetOrder.indexOf(a.coords.join(':')) > planetOrder.indexOf(b.coords.join(':')) ? 1 : -1;
      });

      var features = window.config.features;
      var playerId = $('[name=ogame-player-id]').attr('content');
      var hasHistory = features.charts && window.config.players[playerId] &&
        window._getPlayerScoreTrend(playerId, 'g', 2).hasEnoughHistory;
      var views = createDashboard($wrapper, features, hasHistory);
      const $queues = $('<section class="uipp-production-status" data-uipp-production tabindex="-1">')
        .attr('lang', window._getUippLanguage());
      views.overview.append($queues);
      const plannerView = features.nextbuilds ? window.uipp_upgradePlannerView.render(myPlanets) : null;
      if (plannerView) views.planner.append(plannerView);

      var planetStatsHtml = '';
      var rentabilityTimes = [];
      const { stats: globalStats, fullIn, rows } = statsModel.summarizePlanets(myPlanets, window.config.my.planets, Date.now());
      rows.forEach(function ({ planet, current, moon }) {
        const productionSettings = window.uipp_resourceSettings?.forEstimate(planet);
        // add rentability times to array
        ['metal', 'crystal', 'deuterium'].forEach(function (resource) {
          rentabilityTimes.push({
            coords: planet.coords,
            resource: resource,
            time: window._getRentabilityTime(resource, planet.resources[resource].prod, planet.resources[resource].level),
            level: planet.resources[resource].level + 1,
            inprog: window.config.inprog['[' + planet.coords.join(':') + ']-' + resource] || null
          });
        });

        // add planet stats html
        var href = '#';
        try {
          var link = new URL(planet.href, location.href);
          if (link.origin === location.origin && link.pathname.startsWith('/game/')) href = link.href;
        } catch {
          // A malformed saved link leaves the planet name visible.
        }
        planetStatsHtml += [
          '<tr tabindex="-1" id="' + window._escapeUippHtml(planetResourceRowId(planet.coords)) + '">',
          '<th scope="row" class="uipp-stats-planet-name">',
          '<a href="' + window._escapeUippHtml(href) + '">',
          '<span class="uipp-stats-planet-name">' + window._escapeUippHtml(planet.name) + '</span><br>',
          '<span style="vertical-align: -1px; opacity: .7;" class="uipp-stats-planet-coords" temp="' + planet.averageTemp + '">[' + planet.coords.join(':') + ']</span>',
          '</a>',
          '</th>',
          ['metal', 'crystal', 'deuterium'].map(function (resource) {
            var costs = window.uipp_getCost(resource, planet.resources[resource].level);
            var tooltip = [
              window._num(costs[0]),
              ' ' + window._translate('UNIT_METAL'),
              '<br>',
              window._num(costs[1]),
              ' ' + window._translate('UNIT_CRYSTAL')
            ].join('');

            var inprog = window.config.inprog['[' + planet.coords.join(':') + ']-' + resource];

            if (inprog) {
              tooltip += [
                '<br><br>',
                '⇧ ' + (Number(planet.resources[resource].level) + 1),
                ' : ' + window._time(Math.floor(inprog - Date.now()) / 1000)
              ].join('');
            }

            function _hasBonus (n) {
              var estimatedProd = window.uipp_getProduction(resource, planet.resources[resource].level, planet.averageTemp, n);
              if (Math.abs(1 - (estimatedProd / 3600) / planet.resources[resource].prod) < 0.03) {
                return true;
              }
              return false;
            }
            var outline = 'none';
            var colors = {
              10: '#a25419',
              20: '#a9a7b0',
              30: '#da9f1c'
            };
            const estimatedBonuses = productionSettings ? [] : [10, 20, 30];
            estimatedBonuses.forEach(function (bonus) {
              if (_hasBonus(bonus / 100)) {
                tooltip += [
                  '<br><br>',
                  '⇧ +' + bonus + '%'
                ].join('');
                outline = '2px solid ' + colors[bonus];
              }
            });

            var moonResource = moon[resource];

            return [
              '<td>',
              resourceButton(resource, current[resource] + moonResource, planet.resources[resource].prod, planet.name),
              '<span class="uipp-stats-mine tooltip" style="outline:' + outline + '" title="' + tooltip + '">',
              window._translate('STATS_MINE_LEVEL', { level: planet.resources[resource].level, noBold: true }),
              inprog ? '<span class="icon12px icon_wrench" style="position:absolute;bottom:-3px;right:0;"></span>' : '',
              '</span>',
              '<strong class="uipp-current-resources">' + window._num(current[resource], planet.resources[resource].prod, planet.resources[resource].max) +
                (moonResource ? ' <span class="overmark">+ ' + window._num(moonResource) + '</span>' : '') + '</strong>',
              '<span class="uipp-stats-rate">' + productionRate(planet.resources[resource].prod, 3600, 'TIME_HOUR') + '</span>',
              '<span class="uipp-stats-rate">' + productionRate(planet.resources[resource].prod, 86400, 'TIME_DAY') + '</span>',
              '</button>',
              '</td>'
            ].join('');
          }).join(''),
          '</tr>'
        ].join('');
      });

      // in flight
      var missions = [];
      $('#eventContent .tooltip.tooltipClose').each(function () {
        var $tooltip = $($(this).attr('title'));
        var $tr = $(this).parent().parent();

        var reverse = $tr.find('.icon_movement_reserve').length ? true : false;

        var trCount = $tooltip.find('tr').length;
        var entry = {
          metal: window._gfNumberToJsNumber($tooltip.find('tr:nth-child(' + (trCount - 2) + ') td').last().text()),
          crystal: window._gfNumberToJsNumber($tooltip.find('tr:nth-child(' + (trCount - 1) + ') td').last().text()),
          deuterium: window._gfNumberToJsNumber($tooltip.find('tr:nth-child(' + trCount + ') td').last().text()),
          from: $tr.find('.coordsOrigin a').text().trim(),
          to: $tr.find('.destCoords a').text().trim(),
          nShips: $tr.find('.detailsFleet').text().trim(),
          reverse: reverse
        };

        if (reverse) {
          var to = entry.to;
          entry.to = entry.from;
          entry.from = to;
        }

        missions.push(entry);
      });

      missions = missions.filter(function (mission) {
        var isReturnMissionDuplicate = false;
        missions.forEach(function (otherMission) {
          if (
            mission.reverse &&
            otherMission.from === mission.to &&
            otherMission.to === mission.from &&
            otherMission.nShips === mission.nShips &&
            otherMission.metal === mission.metal &&
            otherMission.crystal === mission.crystal &&
            otherMission.deuterium === mission.deuterium
          ) {
            isReturnMissionDuplicate = true;
          }
        });
        return !isReturnMissionDuplicate;
      });

      var inflight = { metal: 0, crystal: 0, deuterium: 0 };
      missions.forEach(function (mission) {
        inflight.metal += mission.metal;
        inflight.crystal += mission.crystal;
        inflight.deuterium += mission.deuterium;
      });

      if (inflight.metal || inflight.crystal || inflight.deuterium) {
        globalStats.current.metal += inflight.metal;
        globalStats.current.crystal += inflight.crystal;
        globalStats.current.deuterium += inflight.deuterium;

        planetStatsHtml += [
          '<tr class="resources-in-flight">',
          '<th scope="row">' + window._translate('STATS_IN_FLIGHT') + '</th>',
          ['metal', 'crystal', 'deuterium'].map(function (resource) {
            return [
              '<td>',
              resourceButton(resource, inflight[resource], 0, window._translate('STATS_IN_FLIGHT')),
              '<strong>' + window._num(inflight[resource]) + '</strong>',
              '</button>',
              '</td>'
            ].join('');
          }).join(''),
          '</tr>'
        ].join('');
      }

      if (features.stats) {
        const overview = planetOverview(rows, $queues[0], plannerView);
        refreshOverviewQueues = overview.updateQueues;
        views.overview.prepend(resourceSummary(globalStats), overview.section);
        var columns = ['PLAN_PLANET', 'UNIT_METAL', 'UNIT_CRYSTAL', 'UNIT_DEUTERIUM'];
        var $table = $('<table class="uipp-table uipp-planet-stats"><thead><tr></tr></thead><tbody></tbody></table>');
        columns.forEach(function (key) {
          $table.find('thead tr').append($('<th scope="col">').text(window._translate(key)));
        });
        $table.find('tbody').append(planetStatsHtml);

        var $toolbar = $('<div class="uipp-stats-toolbar">');
        $toolbar.append($('<h3>').text(window._translate('STATS_PLANET_RESOURCES')));
        views.planets.append($toolbar);
        if (myPlanets.length || inflight.metal || inflight.crystal || inflight.deuterium) {
          views.planets.append($('<p class="uipp-stats-help">').text(window._translate('STATS_SELECT_RESOURCES')));
          views.planets.append(selectionSummary($table));
          views.planets.append($('<div class="uipp-stats-scroll" tabindex="0" role="region">')
            .attr('aria-label', window._translate('STATS_PLANET_RESOURCES')).append($table));
        } else {
          views.planets.append($('<p class="uipp-stats-help">').text(window._translate('PLAN_NO_DATA')));
        }
        views.planets.append(productionDetails(myPlanets), storageDetails(fullIn, globalStats));

        var $download = $('<button type="button" class="btn_blue uipp-download-stats">')
          .text(window._translate('STATS_DOWNLOAD'))
          .on('click', async function () {
            this.disabled = true;
            try {
              await window._downloadStatsImage(myPlanets, globalStats.prod);
            } catch {
              window.fadeBox(window._translate('STATS_DOWNLOAD_ERROR'), true);
            } finally {
              this.disabled = false;
            }
          });
        $toolbar.append($download);
      }

      if (hasHistory) {
        window._appendSavedUniverseNotice(views.history);
        var current = window.config.players[playerId];
        var history = window.config.history[playerId];

        const charts = $('<div class="uipp-stats-charts">');
        window._renderScoreCharts(charts[0], history, current);
        views.history.append(charts);
      }

      var globalProdWorth = 0;
      globalProdWorth += globalStats.prod.metal * worth.metal;
      globalProdWorth += globalStats.prod.crystal * worth.crystal;
      globalProdWorth += globalStats.prod.deuterium * worth.deuterium;

      rentabilityTimes = rentabilityTimes.map(function (rentability) {
        var costs = window.uipp_getCost(rentability.resource, rentability.level - 1);
        var costsWorth = 0;
        costsWorth += costs[0] * worth.metal;
        costsWorth += costs[1] * worth.crystal;
        var economyTime = costsWorth / globalProdWorth;

        rentability.economyTime = economyTime;
        rentability.time += economyTime;
        rentability.totalCost = costs;

        return rentability;
      });

      // add astrophysics to rentability times
      var astroLevel = window.config.astroTech;
      if (astroLevel && myPlanets.length) {
        var nextAstroLevelForPlanetUnlock = astroLevel;
        var astroCost;
        if (astroLevel % 2 === 1) {
          astroCost = window.uipp_getCummulativeCost('astrophysics', astroLevel, astroLevel + 1);
          nextAstroLevelForPlanetUnlock += 2;
        } else {
          astroCost = window.uipp_getCost('astrophysics', astroLevel);
          nextAstroLevelForPlanetUnlock++;
        }

        var astroCostWorth = 0;
        astroCostWorth += astroCost[0] * worth.metal;
        astroCostWorth += astroCost[1] * worth.crystal;
        astroCostWorth += astroCost[2] * worth.deuterium;

        var astroTime = astroCostWorth / globalProdWorth;

        var lowestMineLevels = _getMyLowestMineLevels();
        var cummulativeLowestMineCosts = {
          metal: window.uipp_getCummulativeCost('metal', 0, lowestMineLevels.metal),
          crystal: window.uipp_getCummulativeCost('crystal', 0, lowestMineLevels.crystal),
          deuterium: window.uipp_getCummulativeCost('deuterium', 0, lowestMineLevels.deuterium)
        };

        var cummulativeLowestMineCostsWorth = 0;
        cummulativeLowestMineCostsWorth += cummulativeLowestMineCosts.metal[0] * worth.metal;
        cummulativeLowestMineCostsWorth += cummulativeLowestMineCosts.metal[1] * worth.crystal;
        cummulativeLowestMineCostsWorth += cummulativeLowestMineCosts.crystal[0] * worth.metal;
        cummulativeLowestMineCostsWorth += cummulativeLowestMineCosts.crystal[1] * worth.crystal;
        cummulativeLowestMineCostsWorth += cummulativeLowestMineCosts.deuterium[0] * worth.metal;
        cummulativeLowestMineCostsWorth += cummulativeLowestMineCosts.deuterium[1] * worth.crystal;

        var newPlanetProductionWorth = 0;
        newPlanetProductionWorth += window.uipp_getProduction('metal', lowestMineLevels.metal) / 3600;
        newPlanetProductionWorth += window.uipp_getProduction('crystal', lowestMineLevels.crystal) / 3600;
        newPlanetProductionWorth += window.uipp_getProduction('deuterium', lowestMineLevels.deuterium) / 3600;

        var mineRentabilityTime = (cummulativeLowestMineCostsWorth + astroCostWorth) / newPlanetProductionWorth;
        var mineEconomyTime = cummulativeLowestMineCostsWorth / globalProdWorth;
        rentabilityTimes.push({
          coords: [],
          resource: 'astrophysics',
          level: nextAstroLevelForPlanetUnlock,
          time: astroTime + mineEconomyTime + mineRentabilityTime,
          astroTime: astroTime,
          mineEconomyTime: mineEconomyTime,
          mineRentabilityTime: mineRentabilityTime,
          astroCost: astroCost,
          mineCost: [
            cummulativeLowestMineCosts.metal[0] + cummulativeLowestMineCosts.crystal[0] + cummulativeLowestMineCosts.deuterium[0],
            cummulativeLowestMineCosts.metal[1] + cummulativeLowestMineCosts.crystal[1] + cummulativeLowestMineCosts.deuterium[1],
            0
          ],
          metalLevel: lowestMineLevels.metal,
          crystalLevel: lowestMineLevels.crystal,
          deuteriumLevel: lowestMineLevels.deuterium,
          inprog: window.config.inprog.astro || null
        });
      }

      // add plasma to rentability array
      if (window.config.plasmaTech) {
        var plasmaRentabilityTime = window._getRentabilityTime('plasma', null, window.config.plasmaTech);
        rentabilityTimes.push({
          coords: [],
          resource: 'plasma',
          level: (window.config.plasmaTech || 0) + 1,
          time: plasmaRentabilityTime,
          totalCost: window.uipp_getCost('plasma', window.config.plasmaTech),
          inprog: window.config.inprog.plasma || null
        });
      }

      // rentability display
      rentabilityTimes = rentabilityTimes.sort(function (a, b) {
        return a.time - b.time;
      });

      var inprogPoints = 0;
      rentabilityTimes.forEach(function (rentability) {
        if (rentability.inprog) {
          inprogPoints += (rentability.totalCost || rentability.astroCost)[0];
          inprogPoints += (rentability.totalCost || rentability.astroCost)[1];
          inprogPoints += (rentability.totalCost || rentability.astroCost)[2];
        }
      });
      inprogPoints = Math.floor(inprogPoints / 1000);
      var playerScores = [];
      for (const player of Object.values(window.config.players)) {
        if (player && Number(player.globalScore)) {
          playerScores.push(Number(player.globalScore));
        }
      }
      playerScores = playerScores.sort(function (a, b) {
        return a < b ? 1 : -1;
      });

      if (features.nextbuilds && rentabilityTimes.length) {
        var $simulation = $('<details class="uipp-stats-details">')
          .append($('<summary>').text(window._translate('STATS_BUILD_SIMULATION')));
        views.planner.append($simulation);
        var currentPlayer = window.config.players[$('[name=ogame-player-id]').attr('content')];
        if (currentPlayer) {
          var playerPositionAfterCompletion = playerScores.filter(function (score) {
            return score > (Number(currentPlayer.globalScore) + inprogPoints);
          }).length;

          $simulation.append($([
            '<div class="uipp-stats-legacy-heading">',
            window._translate('NEXT_MOST_RENTABLE_BUILDS'),
            '</div>',
            '<div style="text-align: center">',
            '<span class="icon12px icon_wrench"></span> ',
            '<span class="undermark">+' + inprogPoints + '</span> ',
            '<span>(' + currentPlayer.globalPosition + ' → ' + playerPositionAfterCompletion + ')</span>',
            '</div>'
          ].join('')));
        }

        var $rentabilityWrapper = $('<div style="text-align:center" class="rentability"></div>');
        rentabilityTimes.forEach(function (rentability, i) {
          var tooltip;
          if (rentability.resource === 'plasma') {
            tooltip = window._translate('ROI', {
              time: window._time(rentability.time),
              tradeRate: window.config.tradeRate.join(' / ')
            });
            tooltip += '<br>';
            tooltip += '<br>' + window._translate('RENTABILITY_PLASMA', {
              level: rentability.level,
              totalCost: window._num(rentability.totalCost).join(' / ')
            });
            tooltip = tooltip.replace(/<\/?span[^>]*>/g, '');
            $rentabilityWrapper.append($([
              '<span class="tooltip" title="' + tooltip + '"',
              ' style="display:inline-block;margin:5px;position:relative;height:50px;width:50px;"',
              ' onclick="uipp_toggleSimulateNextBuild(this, ' + i + ')">',
              '<img src="' + window.uipp_images[rentability.resource] + '" height="50"/>',
              '<span class="shadowed" style="position:absolute;width:100%;display:inline-block;line-height:50px;text-align:center;left:0;top: 0;font-size:26px;">' + rentability.level + '</span>',
              rentability.inprog ? '<span class="icon12px icon_wrench" style="position:absolute;bottom:0;right:0;"></span>' : '',
              '</span>',
            ].join('')));
          } else if (rentability.resource === 'astrophysics') {
            tooltip = window._translate('ROI', {
              time: window._time(rentability.time),
              tradeRate: window.config.tradeRate.join(' / ')
            });
            tooltip += '<br>';
            tooltip += '<br>' + window._translate('RENTABILITY_ASTRO', {
              level: rentability.level,
              mineLevel: rentability.metalLevel + ' / ' + rentability.crystalLevel + ' / ' + rentability.deuteriumLevel,
              astroTime: window._time(rentability.astroTime),
              mineEconomyTime: window._time(rentability.mineEconomyTime),
              mineTime: window._time(rentability.mineRentabilityTime),
              mineCost: window._num(rentability.mineCost).join(' / '),
              astroCost: window._num(rentability.astroCost).join(' / ')
            });
            tooltip = tooltip.replace(/<\/?span[^>]*>/g, '');
            $rentabilityWrapper.append($([
              '<span class="tooltip" title="' + tooltip + '"',
              ' style="display:inline-block;margin:5px;position:relative;height:50px;width:50px;"',
              ' onclick="uipp_toggleSimulateNextBuild(this, ' + i + ')">',
              '<img src="' + window.uipp_images[rentability.resource] + '" height="50"/>',
              '<span class="shadowed" style="position:absolute;width:100%;display:inline-block;line-height:50px;text-align:center;left:0;top: 0;font-size:26px;">' + rentability.level + '</span>',
              rentability.inprog ? '<span class="icon12px icon_wrench" style="position:absolute;bottom:0;right:0;"></span>' : '',
              '</span>',
            ].join('')));
          } else {
            tooltip = window._translate('ROI', {
              time: window._time(rentability.time),
              tradeRate: window.config.tradeRate.join(' / ')
            });
            tooltip += '<br>';
            tooltip += '<br>' + window._translate('RENTABILITY_MINE_' + rentability.resource.toUpperCase(), {
              level: rentability.level,
              economyTime: window._time(rentability.economyTime),
              coords: '[' + rentability.coords.join(':') + ']',
              totalCost: window._num(rentability.totalCost).join(' / ')
            });
            tooltip = tooltip.replace(/<\/?span[^>]*>/g, '');
            $rentabilityWrapper.append($([
              '<span class="tooltip" title="' + tooltip + '"',
              ' style="display:inline-block;margin:5px;position:relative;height:50px;width:50px;cursor:pointer;user-select:none"',
              ' onclick="uipp_toggleSimulateNextBuild(this, ' + i + ')">',
              '<img src="' + window.uipp_images[rentability.resource] + '" height="50"/>',
              '<span class="shadowed" style="position:absolute;width:100%;display:inline-block;line-height:35px;text-align:center;left:0;top: 0;font-size:19px;">' + rentability.level + '</span>',
              '<span class="shadowed" style="position:absolute;width:100%;display:inline-block;line-height:35px;text-align:center;left:0;top: 17px;font-size:9px;">[' + rentability.coords.join(':') + ']</span>',
              rentability.inprog ? '<span class="icon12px icon_wrench" style="position:absolute;bottom:0;right:0;"></span>' : '',
              '</span>',
            ].join('')));
          }
        });

        $simulation.append($rentabilityWrapper);
        $simulation.append($('<div class="uipp-stats-help">').append(window._translate('RENTABILITY_EXPLAINATION')));

        // allow to simulate next builds
        var simulatedNextBuilds = {};
        window.uipp_toggleSimulateNextBuild = function (el, i) {
          var rentability = rentabilityTimes[i];
          var $el = $(el);
          $el.toggleClass('uipp-selected');
          $el.css('outline-offset', '3px');

          var id = (rentability.coords || []).join('-') + rentability.resource;

          if ($el.hasClass('uipp-selected')) {
            simulatedNextBuilds[id] = rentability;
          } else {
            delete simulatedNextBuilds[id];
          }

          window.uipp_refreshSimulationDisplay();
        };

        window.uipp_resetSimulation = function () {
          simulatedNextBuilds = {};
          $('.rentability .uipp-selected').removeClass('uipp-selected');

          window.uipp_refreshSimulationDisplay();
        };

        window.uipp_refreshSimulationDisplay = function () {
          var $selectedWrapper = $('.uipp-simulation');
          if ($selectedWrapper) {
            $selectedWrapper.remove();
          }

          if (Object.keys(simulatedNextBuilds).length === 0) {
            return;
          }

          const { costs, seconds } = statsModel.simulatedConstruction(Object.values(simulatedNextBuilds), worth, globalProdWorth);

          $rentabilityWrapper.append([
            '<div class="uipp-simulation"',
            ' style="cursor:pointer;margin-top: 15px;font-size: 16px;"',
            ' onclick="uipp_resetSimulation()">',
            costs.map(function (n) {
              return window._num(n);
            }).join(' / '),
            ' ≈ ' + window._time(seconds, -1),
            '</div>'
          ].join(''));
        };
      }

      window._insertHtml($wrapper);
      refreshOverviewQueues?.();
    });

    const resources = ['metal', 'crystal', 'deuterium'];

    function createDashboard ($wrapper, features, hasHistory) {
      $wrapper.addClass('uipp-stats-dashboard');
      $wrapper.append($('<h2>').text(window._translate('MENU_STATS')));
      const $tabs = $('<div class="uipp-stats-tabs" role="tablist">').attr('aria-label', window._translate('MENU_STATS'));
      $wrapper.append($tabs);
      const tabs = [];
      const views = {};
      function select (index, focus) {
        tabs.forEach(({ button, panel }, position) => {
          const active = position === index;
          button.setAttribute('aria-selected', String(active));
          button.tabIndex = active ? 0 : -1;
          panel.hidden = !active;
        });
        if (focus) tabs[index].button.focus();
      }

      const sections = [
        ['overview', 'STATS_TAB_OVERVIEW', true],
        ['planets', 'STATS_TAB_PLANETS', features.stats],
        ['planner', 'STATS_TAB_PLANNER', features.nextbuilds],
        ['history', 'STATS_TAB_HISTORY', hasHistory]
      ];
      for (const [key, label, enabled] of sections) {
        if (!enabled) continue;
        const index = tabs.length;
        const panelId = 'uipp-stats-' + key;
        const tabId = panelId + '-tab';
        const $button = $('<button type="button" role="tab">').text(window._translate(label))
          .attr({ id: tabId, 'aria-controls': panelId });
        const $panel = $('<section class="uipp-stats-panel" role="tabpanel">')
          .attr({ id: panelId, 'aria-labelledby': tabId });
        $button.on('click', () => select(index, false));
        $button.on('keydown', event => {
          const last = tabs.length - 1;
          const targets = {
            ArrowLeft: index === 0 ? last : index - 1,
            ArrowRight: index === last ? 0 : index + 1,
            Home: 0,
            End: last
          };
          if (!Object.hasOwn(targets, event.key)) return;
          event.preventDefault();
          select(targets[event.key], true);
        });
        tabs.push({ button: $button[0], panel: $panel[0] });
        $tabs.append($button);
        $wrapper.append($panel);
        views[key] = $panel;
      }
      if (tabs.length === 1) $tabs.hide();
      select(0, false);
      return views;
    }

    function resourceLabel (resource) {
      return window._translate('UNIT_' + resource.toUpperCase());
    }

    function planetResourceRowId (coords) {
      return 'uipp-stats-resources-' + coords.join('-');
    }

    function planetOverview (rows, queuePanel, plannerView) {
      const t = window._translate;
      const locale = window._getUippLanguage();
      const number = new Intl.NumberFormat(locale, { signDisplay: 'exceptZero', maximumFractionDigits: 1 });
      const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
      const columns = ['PLAN_PLANET', 'STATS_OVERVIEW_QUEUE', 'UNIT_ENERGY', 'STATS_OVERVIEW_STORAGE'];
      const labels = columns.map(key => t(key));
      const $section = $('<section class="uipp-stats-card uipp-planet-overview">')
        .append($('<h3>').text(t('STATS_OVERVIEW_PLANETS')));
      const $header = $('<tr>').append(labels.map(text => $('<th scope="col">').text(text)));
      const $body = $('<tbody>');
      const queueKinds = ['building', 'lfbuilding', 'lfresearch', 'shipyard', 'shipyardExtended'];
      const queueCells = [];
      const currentCoords = window._getCurrentPlanetCoordinates?.().join(':');
      const currentPlanetId = document.querySelector('meta[name=ogame-planet-type][content=moon]') ?
        null : document.querySelector('meta[name=ogame-planet-id]')?.content;
      const entries = new Map(rows.map(row => [row.planet.coords.join(':'), row]));
      $('#planetList a.planetlink').each(function () {
        const coords = $(this).find('.planet-koords').text().trim().match(/^\[(\d+):(\d+):(\d+)\]$/)?.slice(1).map(Number);
        if (!coords) return;
        const key = coords.join(':');
        if (!entries.has(key)) entries.set(key, { planet: {
          coords, href: this.href, name: $(this).find('.planet-name').text().trim()
        } });
      });

      function cell (row, column, action, accessibleName) {
        const $cell = $('<td>').append($('<span aria-hidden="true" class="uipp-stats-mobile-label">').text(labels[column]));
        const $value = $('<span>');
        if (action) {
          $cell.append($('<button type="button" class="uipp-overview-action">').on('click', action).append(
            $('<span class="uipp-stats-visually-hidden">').text(labels[column] + ' · ' + accessibleName + ' · '), $value));
        } else {
          $cell.append($value);
        }
        row.append($cell);
        return $value;
      }

      for (const { planet, current } of entries.values()) {
        const coords = '[' + planet.coords.join(':') + ']';
        const name = planet.name ? planet.name + ' ' + coords : coords;
        const $row = $('<tr>').append($('<th scope="row">').text(name));
        const planetId = planet.href?.match(/[?&]cp=(\d+)(?:[&#]|$)/)?.[1] ||
          (currentCoords === planet.coords.join(':') ? currentPlanetId : null);
        const $queue = cell($row, 1, () => queuePanel.focus(), name);
        queueCells.push({ planetId, $queue });
        const energy = planet.resources?.energy;
        const $energy = cell($row, 2, planet.resources && plannerView ? () => {
          document.getElementById('uipp-stats-planner-tab')?.click();
          plannerView.dispatchEvent(new CustomEvent('uipp-show-energy', { detail: planet.coords.join(':') }));
        } : null, name);
        $energy.text(Number.isFinite(energy) ? t(energy < 0 ? 'STATS_OVERVIEW_ENERGY_LOW' : 'STATS_OVERVIEW_ENERGY_OK') +
          ' · ' + number.format(energy) : t('STATS_OVERVIEW_UNKNOWN')).attr('data-warning', String(energy < 0));

        const closest = resources.reduce((best, resource) => {
          const max = planet.resources?.[resource]?.max;
          const amount = current?.[resource];
          if (!Number.isFinite(max) || max <= 0 || !Number.isFinite(amount)) return best;
          const fill = Math.max(0, amount / max);
          return !best || fill > best.fill ? { resource, fill } : best;
        }, null);
        const $storage = cell($row, 3, closest ? () => {
          document.getElementById('uipp-stats-planets-tab')?.click();
          document.getElementById(planetResourceRowId(planet.coords))?.focus();
        } : null, name);
        if (closest) {
          const { fill, resource } = closest;
          const status = fill >= 1 ? 'STATS_OVERVIEW_STORAGE_FULL' : 'STATS_OVERVIEW_STORAGE_NEAR';
          const label = resourceLabel(resource) + ' · ' + percent.format(fill);
          $storage.text(fill >= 0.9 ? t(status) + ' · ' + label : label).attr('data-warning', String(fill >= 0.9));
        } else {
          $storage.text(t('STATS_OVERVIEW_UNKNOWN'));
        }
        $body.append($row);
      }

      if (entries.size) {
        $section.append($('<div class="uipp-stats-scroll">').append(
          $('<table class="uipp-table uipp-planet-stats">').append($('<thead>').append($header), $body)));
      } else {
        $section.append($('<p class="uipp-stats-help">').text(t('PLAN_NO_DATA')));
      }

      let timer;
      function updateQueues () {
        clearTimeout(timer);
        if (!$section[0].isConnected) return;
        const timings = window.uipp_upgradePlanner?.queueTimings() || {};
        const now = Date.now();
        let nextUpdate = false;
        for (const { planetId, $queue } of queueCells) {
          const records = queueKinds.map(kind => timings[kind + ':' + planetId]).filter(Boolean);
          const next = records.filter(record => record.endAt > now).sort((a, b) => a.endAt - b.endAt)[0];
          let text = t(records.some(record => record.endAt === null) ? 'STATS_OVERVIEW_QUEUE_QUIET' : 'STATS_OVERVIEW_UNKNOWN');
          if (next) {
            text = t(next.partial ? 'STATS_OVERVIEW_BATCH' : 'STATS_OVERVIEW_QUEUE_ACTIVE') + ' · ' +
              window._time(Math.ceil((next.endAt - now) / 1000));
            nextUpdate = true;
          }
          if ($queue.text() !== text) $queue.text(text);
        }
        if (nextUpdate) timer = setTimeout(updateQueues, 1000);
      }
      return { section: $section, updateQueues };
    }

    function productionRate (production, seconds, unit) {
      const amount = Math.floor(production * seconds);
      if (!Number.isFinite(amount)) return '—';
      return (amount > 0 ? '+' : '') + window._num(amount) + ' / ' + window._translate(unit);
    }

    function resourceSummary (stats) {
      const $section = $('<section class="uipp-stats-card">');
      $section.append($('<h3>').text(window._translate('STATS_RESOURCE_TOTALS')));
      if (!stats.planetCount && !resources.some(resource => stats.current[resource] > 0)) {
        return $section.append($('<p class="uipp-stats-help">').text(window._translate('PLAN_NO_DATA')));
      }
      const $grid = $('<div class="uipp-stats-metrics">');
      for (const resource of resources) {
        const $card = $('<div class="uipp-stats-metric">');
        const $label = $('<div class="uipp-stats-resource-label">')
          .append($('<img alt="">').attr('src', window.uipp_images.resources[resource]))
          .append($('<span>').text(resourceLabel(resource)));
        $card.append($label);
        $card.append($('<strong class="uipp-current-global-resources">').append(String(window._num(stats.current[resource], stats.prod[resource]))));
        $card.append($('<div class="uipp-stats-rate">').text(productionRate(stats.prod[resource], 3600, 'TIME_HOUR')));
        $card.append($('<div class="uipp-stats-rate">').text(productionRate(stats.prod[resource], 86400, 'TIME_DAY')));
        $grid.append($card);
      }
      return $section.append($grid);
    }

    function resourceButton (resource, current, production, place) {
      const name = window._escapeUippHtml([place, resourceLabel(resource)].filter(Boolean).join(' · '));
      return '<button type="button" class="uipp-stats-resource" aria-pressed="false" data-resource="' + resource +
        '" data-current="' + current + '" data-production="' + production + '">' +
        '<span class="uipp-stats-visually-hidden">' + name + '</span>' +
        '<span class="uipp-stats-mobile-label" aria-hidden="true">' + window._escapeUippHtml(resourceLabel(resource)) + '</span>';
    }

    function selectionSummary ($table) {
      const $selection = $('<section class="uipp-stats-card uipp-stats-selection" hidden>');
      const $heading = $('<div class="uipp-stats-toolbar">')
        .append($('<h3>').text(window._translate('STATS_SELECTION_TOTAL')));
      const $reset = $('<button type="button" class="uipp-stats-button">').text(window._translate('STATS_CLEAR_SELECTION'));
      const $totals = $('<dl class="uipp-stats-summary">');
      $heading.append($reset);
      $selection.append($heading, $totals);
      function update () {
        const chosen = [...$table[0].querySelectorAll('button[data-resource][aria-pressed="true"]')];
        $selection[0].hidden = chosen.length === 0;
        $totals.empty();
        if (!chosen.length) return;
        for (const resource of resources) {
          const total = chosen.filter(button => button.dataset.resource === resource)
            .reduce((sum, button) => ({
              current: sum.current + Number(button.dataset.current),
              production: sum.production + Number(button.dataset.production)
            }), { current: 0, production: 0 });
          $totals.append($('<div>').append($('<dt>').text(resourceLabel(resource)),
            $('<dd>').append(String(window._num(total.current, total.production)))));
        }
      }
      $table.on('click', 'button[data-resource]', function () {
        this.setAttribute('aria-pressed', String(this.getAttribute('aria-pressed') !== 'true'));
        update();
      });
      $reset.on('click', () => {
        const chosen = $table[0].querySelectorAll('button[data-resource][aria-pressed="true"]');
        for (const button of chosen) button.setAttribute('aria-pressed', 'false');
        chosen[0]?.focus();
        update();
      });
      return $selection;
    }

    function productionDetails (planets) {
      const translate = window._translate;
      const locale = window._getUippLanguage();
      const number = new Intl.NumberFormat(locale);
      const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 });
      const date = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
      const quantities = ['metal', 'crystal', 'deuterium', 'energy'];
      const columns = ['STATS_PRODUCTION_SOURCE', 'UNIT_METAL', 'UNIT_CRYSTAL', 'UNIT_DEUTERIUM', 'UNIT_ENERGY'];
      const $panel = $('<details class="uipp-stats-details uipp-production-details">')
        .append($('<summary>').text(translate('STATS_PRODUCTION_DETAILS')),
          $('<p class="uipp-stats-help">').text(translate('STATS_PRODUCTION_READ')));
      for (const planet of planets) {
        const detail = planet.productionSettings;
        if (!Array.isArray(detail?.rows) || !Number.isFinite(detail.seenAt) ||
            !Number.isFinite(detail.energy?.balance)) continue;
        const energy = detail.energy;
        const $planet = $('<details class="uipp-stats-details">').append($('<summary>')
          .text(planet.name + ' [' + planet.coords.join(':') + ']'));
        const $metrics = $('<dl class="uipp-stats-summary">');
        const values = [
          ['STATS_PRODUCTION_FACTOR', Number.isFinite(detail.factor) ? percent.format(detail.factor / 100) : '—'],
          ['STATS_ENERGY_GENERATED', Number.isFinite(energy.generated) ? number.format(energy.generated) : '—'],
          ['STATS_ENERGY_USED', Number.isFinite(energy.generated) ? number.format(energy.generated - energy.balance) : '—'],
          ['STATS_ENERGY_BALANCE', number.format(energy.balance)]
        ];
        for (const [label, value] of values) {
          $metrics.append($('<div>').append($('<dt>').text(translate(label)), $('<dd>').text(value)));
        }
        $planet.append($('<p class="uipp-stats-help">').text(translate('STATS_PRODUCTION_SEEN', {
          date: date.format(detail.seenAt), noBold: true
        })), $metrics);

        const $head = $('<tr>');
        for (const column of columns) $head.append($('<th scope="col">').text(translate(column)));
        const $body = $('<tbody>');
        function appendRow (label, values) {
          const $row = $('<tr>').append($('<th scope="row">').text(label));
          for (const value of values) $row.append($('<td>').text(Number.isFinite(value) ? number.format(value) : '—'));
          $body.append($row);
        }
        appendRow(translate('STATS_PRODUCTION_HOUR'), [...quantities.slice(0, -1).map(key => detail.hourly?.[key]), energy.balance]);
        for (const entry of detail.rows) {
          const values = quantities.map(key => entry?.values?.[key]);
          if (values.some(value => Number.isFinite(value) && value !== 0)) appendRow(entry.label, values);
        }
        $planet.append($('<div class="uipp-stats-scroll" tabindex="0" role="region">')
          .attr('aria-label', translate('STATS_PRODUCTION_DETAILS') + ' · ' + planet.name)
          .append($('<table class="uipp-table">').append($('<thead>').append($head), $body)));
        $panel.append($planet);
      }
      return $panel;
    }

    function storageDetails (fullIn, stats) {
      const $details = $('<details class="uipp-stats-details">')
        .append($('<summary>').text(window._translate('STATS_STORAGE')));
      const $grid = $('<div class="uipp-stats-metrics">');
      for (const resource of resources) {
        const $group = $('<div class="uipp-stats-metric">').append($('<h4>').text(resourceLabel(resource)));
        const closest = fullIn[resource].filter(item => Number.isFinite(item.time))
          .sort((a, b) => a.time - b.time).slice(0, 3);
        const $list = $('<dl class="uipp-stats-storage-list">');
        for (const entry of closest) {
          $list.append($('<div>').append(
            $('<dt>').text(entry.planet.name || '[' + entry.planet.coords.join(':') + ']'),
            entry.time === 0 ? $('<dd>').text(window._translate('STATS_STORAGE_FULL')) :
              $('<dd>').append(window._time(entry.time, -1))
          ));
        }
        $group.append(closest.length ? $list : $('<p class="uipp-stats-help">').text('—'));
        $grid.append($group);
      }
      const $mineDetails = $('<details class="uipp-stats-details">')
        .append($('<summary>').text(window._translate('STATS_MINES_AND_RATIO')));
      if (stats.planetCount) {
        const $metrics = $('<div class="uipp-stats-metrics">');
        const average = new Intl.NumberFormat(window._getUippLanguage(), { maximumFractionDigits: 1 });
        for (const resource of resources) {
          const base = stats.prod[resource];
          const parts = base > 0 ? resources.map(name => Math.floor(stats.prod[name] / base * 100) / 100) : [];
          const $metric = $('<div class="uipp-stats-metric">').append($('<h4>').text(resourceLabel(resource)));
          $metric.append($('<p>').text(window._translate('STATS_AVERAGE_LEVEL', {
            level: average.format(stats.level[resource] / stats.planetCount), noBold: true
          })));
          if (parts.length && parts.every(Number.isFinite)) {
            $metric.append($('<p class="uipp-stats-rate">').text('M / C / D · ' + parts.join(' / ')));
          }
          $metrics.append($metric);
        }
        $mineDetails.append($metrics);
      } else {
        $mineDetails.append($('<p class="uipp-stats-help">').text(window._translate('PLAN_NO_DATA')));
      }
      return [$details.append($grid)[0], $mineDetails[0]];
    }

    function _getMyLowestMineLevels () {
      var lowestMineLevels = {
        metal: Infinity,
        crystal: Infinity,
        deuterium: Infinity
      };
      for (var key in window.config.my.planets) {
        var myPlanet = window.config.my.planets[key];
        if (myPlanet.resources && !myPlanet.isMoon) {
          ['metal', 'crystal', 'deuterium'].forEach(function (res) {
            if (myPlanet.resources[res].level < lowestMineLevels[res]) {
              lowestMineLevels[res] = myPlanet.resources[res].level;
            }
          });
        }
      }
      for (var resource of Object.keys(lowestMineLevels)) {
        if (!Number.isFinite(lowestMineLevels[resource])) lowestMineLevels[resource] = 0;
      }
      return lowestMineLevels;
    }
  };
})();
