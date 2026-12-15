(() => {
  'use strict';
  window._addCostsHelperInterval = function _addCostsHelperInterval () {
    var planner = window.uipp_upgradePlanner;
    var population = window.uipp_lifeformPopulation;
    var component = new URLSearchParams(location.search).get('component');
    var offersNativeMaximum = component === 'shipyard' || component === 'defenses';
    if (window.config.features.nextbuilds) planner.readLevels();
    var resources = window._getCurrentPlanetResources();

    if (!resources) {
      return;
    }

    var resNames = planner.resources;
    var missingResources = {};
    var trackedResources = Object.fromEntries(resNames.map(res => [res, planner.trackAmount()]));
    var trackedPopulation = planner.trackAmount();
    var updateTiming;
    var closeTimingPanel;
    document.addEventListener('uipp-queue-timings', function () { updateTiming?.(); });

    var element = '#technologydetails_content .content';

    window._enhanceOnceOnDomChange (element, function () {
      closeTimingPanel?.();
      var costs = {};
      var $detail = $(this).closest('#technologydetails');
      if (!$detail.length) $detail = $('#technologydetails');
      var $costs = $detail.find('.costs');
      var technologyId = Number($detail.attr('data-technology-id'));
      var requiredPopulation = population?.requirement($detail[0], technologyId);
      if (!$costs.length && !requiredPopulation) return;
      var now = Date.now();
      var balances = planner.snapshot(resources, now, true);
      resNames.forEach(function (res) {
        var $cost = $costs.find('.' + res + '[data-value], .resource.' + res).first();
        var value = $cost.attr('data-value');
        var raw = planner.number(value);
        costs[res] = !$cost.length ? 0 : (Number.isInteger(raw) ? raw :
          (value ? planner.number(window._gfNumberToJsNumber(value)) : null));
        missingResources[res] = balances[res].now === null ? 0 : costs[res] - balances[res].now;
      });
      if (!resNames.every(res => costs[res] !== null && costs[res] >= 0)) return;
      if (window.config.features.nextbuilds) {
        planner.readLevels();
        planner.observe($detail[0], costs);
      }
      var hasResourceCosts = resNames.some(res => costs[res] > 0);
      if (window.config.features.missingresources && (hasResourceCosts || requiredPopulation)) {
        if (hasResourceCosts) _addRessourceCountHelper($costs);
        _showTimingPanel(this, $detail, costs, technologyId, requiredPopulation);
      }

      if (hasResourceCosts) {

        // Keep the extra quantity hint on other pages for players without Commander.
        if (!offersNativeMaximum && (window.config.features.missingresources || window.config.features.minetext) &&
            $('.commander.on').length === 0) {
          _addProductionMaximumBuildableTextHelper(costs, balances);
        }

        if (window.config.features.minetext) {
          _addProductionRentabilityTimeTextHelper();
        }
      }
    });

    function _addRessourceCountHelper ($costs) {
      $costs.css('top', '110px');
      resNames.forEach(function (res) {
        var $element = $costs.find('.' + res + '.tooltip:not(.enhanced)').first();
        $element.css('height', '65px');
        if (missingResources[res] > 0) {
          $element.append('<div class="enhancement">-' + window._num(missingResources[res], -1 * resources[res].prod) + '</div>');
        }

        $element.addClass('enhanced');
      });
    }

    function _showTimingPanel (content, $detail, costs, technologyId, requiredPopulation) {
      if ($detail.find('#build_amount, .build_amount').length) return;
      var menu = document.getElementById('menuTable');
      if (!menu) return;
      var wrapper = content.closest('#technologydetails_wrapper') || content.closest('#technologydetails_content');
      var duration = planner.duration($detail.find('.build_duration time').attr('datetime'));
      var transport = window.uipp_transportPlanner;
      var target = {
        coords: window._getCurrentPlanetCoordinates(),
        isMoon: Boolean(document.querySelector('meta[name=ogame-planet-type][content=moon]'))
      };
      var targetKey = '[' + target.coords.join(':') + ']' + (target.isMoon ? 'L' : '');
      var colonies = transport?.sources(window.config.my?.planets || {}, target) || [];
      var { panel, update } = window.uipp_upgradePlannerView.createSidebar(colonies.length > 0, refreshTiming);
      var timingTimer;

      function placePanel () {
        if (panel.hidden) return;
        var bounds = menu.getBoundingClientRect();
        var gap = 8;
        var availableWidth = Math.floor(bounds.left) - 2 * gap;
        var docked = availableWidth >= 160;
        var width = docked ? Math.min(232, availableWidth) : bounds.width;
        panel.classList.toggle('uipp-upgrade-estimates-docked', docked);
        panel.style.width = width + 'px';

        if (docked) {
          var top = Math.max(gap, Math.min(bounds.top, window.innerHeight - 160));
          panel.style.setProperty('--uipp-estimates-top', top + 'px');
          panel.style.left = Math.floor(bounds.left) - width - gap + 'px';
          if (panel.parentElement !== document.body) document.body.append(panel);
        } else if (menu.nextElementSibling !== panel) {
          menu.after(panel);
        }
      }

      function syncVisibility () {
        if (!menu.isConnected || !wrapper.isConnected || !wrapper.contains(content)) {
          closeTimingPanel();
          return;
        }
        var wasHidden = panel.hidden;
        panel.hidden = !menu.offsetWidth || !wrapper.offsetHeight || !content.getClientRects().length ||
          getComputedStyle(content).visibility !== 'visible';
        placePanel();
        if (wasHidden) refreshTiming();
      }

      function refreshTiming () {
        if (!panel.hidden && !document.hidden) updateTiming?.();
      }

      // The game can hide the details without clearing their markup.
      var changes = new MutationObserver(syncVisibility);
      for (var node = content; node !== wrapper.parentElement; node = node.parentElement) {
        changes.observe(node, { childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
      }
      changes.observe(wrapper.parentElement, { childList: true });
      var size = new ResizeObserver(syncVisibility);
      size.observe(wrapper);
      size.observe(menu);
      window.addEventListener('resize', syncVisibility);
      window.addEventListener('scroll', placePanel, { passive: true });
      document.addEventListener('visibilitychange', refreshTiming);

      closeTimingPanel = function () {
        changes.disconnect();
        size.disconnect();
        window.clearInterval(timingTimer);
        window.removeEventListener('resize', syncVisibility);
        window.removeEventListener('scroll', placePanel);
        document.removeEventListener('visibilitychange', refreshTiming);
        panel.remove();
        updateTiming = null;
        closeTimingPanel = null;
      };
      syncVisibility();

      updateTiming = function () {
        var now = Date.now();
        var planetId = document.querySelector('meta[name=ogame-planet-id]')?.content;
        var slot = planner.queueSlot(planner.queueTimings(), technologyId, planetId, now);
        var balances = planner.snapshot(resources, now, true, trackedResources);
        var settings = window.uipp_resourceSettings?.forEstimate(window.config.my?.planets?.[targetKey], {
          ...balances, energy: planner.number(window.uipp_readResourceBar?.()?.energy?.amount) ?? resources.energy
        }, now);
        var lifeforms = requiredPopulation && population.estimate(requiredPopulation, technologyId, now, trackedPopulation);
        var wait = lifeforms?.seconds ?? 0;
        var earliest = Math.max(slot.seconds, Number.isFinite(wait) ? wait : 0);
        var estimate = planner.startEstimate(balances, costs, earliest);
        var tile = document.querySelector('.technology[data-technology="' + technologyId + '"]');
        var unavailable = tile?.dataset.status === 'off' || tile?.classList.contains('off');
        var populationBlocksStart = !Number.isFinite(wait) ||
          ((lifeforms?.needsHousing || lifeforms?.needsFood) && estimate.seconds > 0);
        var conditional = unavailable && lifeforms?.missing > 0;
        update({
          estimate, slot, now, unavailable, conditional, duration, lifeforms, settings,
          showSlot: technologyId > 0 && (!unavailable || Boolean(lifeforms)),
          canStart: technologyId > 0 && !populationBlocksStart && (!unavailable || conditional),
          compareTransport: reserve => transport.compare({
            sources: colonies, target, balances, costs, earliest, localStart: estimate.seconds, now, reserve
          })
        });
      }
      updateTiming();
      timingTimer = window.setInterval(refreshTiming, 1000);
    }

    function _addProductionMaximumBuildableTextHelper (costs, balances) {
      var $amount = $('#technologydetails .content .information .build_amount > label:not(.enhanced)');

      if ($amount.length > 0) {
        var max = Math.floor(Math.min(...resNames.filter(res => costs[res] > 0).map(res => (
          balances[res].now === null ? NaN : balances[res].now / costs[res]
        ))));

        if (isFinite(max)) {
          $amount.append('<span class="enhancement"> (' + max + ')</span>');
        }

        $amount.addClass('enhanced');
      }
    }

    function _addProductionRentabilityTimeTextHelper () {
      var tradeRateStr = window.config.tradeRate.map(String).join(' / ');

      // if we are viewing a metal mine, computes rentability time
      if ($('#resources_1_large:not(.enhanced)').length > 0) {
        $('#content .production_info').append('<li class="enhancement">' + window._translate('ROI', {
          time: window._time(window._getRentabilityTime('metal', resources.metal.prod, resources.metal.level)),
          tradeRate: tradeRateStr
        }) + '</li>');
        $('#resources_1_large').addClass('enhanced');
      }

      // if we are viewing a crystal mine, computes rentability time
      else if ($('#resources_2_large:not(.enhanced)').length > 0) {
        $('#content .production_info').append('<li class="enhancement">' + window._translate('ROI', {
          time: window._time(window._getRentabilityTime('crystal', resources.crystal.prod, resources.crystal.level)),
          tradeRate: tradeRateStr
        }) + '</li>');
        $('#resources_2_large').addClass('enhanced');
      }

      // if we are viewing a deuterium mine, computes rentability time
      else if ($('#resources_3_large:not(.enhanced)').length > 0) {
        $('#content .production_info').append('<li class="enhancement">' + window._translate('ROI', {
          time: window._time(window._getRentabilityTime('deuterium', resources.deuterium.prod, resources.deuterium.level)),
          tradeRate: tradeRateStr
        }) + '</li>');
        $('#resources_3_large').addClass('enhanced');
      }

      // if we are viewing a plasma technology, computes rentability time
      else if ($('#research_122_large:not(.enhanced)').length > 0) {
        var technologyLevel = Number($('#content span.level').text().trim().split(' ').pop()) || 0;
        var rentabilityTime = window._getRentabilityTime('plasma', null, technologyLevel);
        $('#content .production_info').append('<li class="enhancement">' + window._translate('ROI', {
          time: window._time(rentabilityTime),
          tradeRate: tradeRateStr
        }) + '</li>');
        $('#research_122_large').addClass('enhanced');
      }
    }
  };
})();
