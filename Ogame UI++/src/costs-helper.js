var fn = function () {
  'use strict';
  window._addCostsHelperInterval = function _addCostsHelperInterval () {
    var planner = window.uipp_upgradePlanner;
    var worth = window.uipp_getResourcesWorth();
    if (window.config.features.nextbuilds) planner.readLevels();
    var resources = window._getCurrentPlanetResources();

    if (!resources) {
      return;
    }

    var resNames = planner.resources;
    var missingResources = {};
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
      if (!$costs.length) return;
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
      if (resNames.some(res => costs[res] > 0)) {

        if (window.config.features.missingresources) {
          _addRessourceCountHelper($costs);
          _showTimingPanel(this, $detail, costs);
        }

        // for non-commanders only
        if ((window.config.features.missingresources || window.config.features.minetext) &&
            $('.commander.on').length === 0) {
          _addProductionMaximumBuildableTextHelper(costs, balances);
        }

        if (window.config.features.minetext) {
          _addProductionEconomyTimeTextHelper(costs);
          _addProductionRentabilityTimeTextHelper(costs);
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

    function _addProductionEconomyTimeTextHelper (costs) {
      var $el = null;
      $el = $('#technologydetails .content .information > ul:not(.enhanced-economy-time)')
      $el.addClass('enhanced-economy-time');

      var totalPrice = costs.metal * worth.metal
        + costs.crystal * worth.crystal
        + costs.deuterium * worth.deuterium;

      var totalProd = resources.metal.prod * worth.metal
        + resources.crystal.prod * worth.crystal
        + resources.deuterium.prod * worth.deuterium;

      $el.append('<li class="enhancement" style="margin: 0;">' + window._translate('ECONOMY_TIME', {
        time: window._time(totalPrice / totalProd)
      }) + '</li>');
    }

    function _showTimingPanel (content, $detail, costs) {
      if ($detail.find('#build_amount, .build_amount').length) return;
      var menu = document.getElementById('menuTable');
      if (!menu) return;
      var wrapper = content.closest('#technologydetails_wrapper') || content.closest('#technologydetails_content');
      var technologyId = Number($detail.attr('data-technology-id'));
      var duration = planner.duration($detail.find('.build_duration time').attr('datetime'));
      var view = window.uipp_upgradePlannerView;
      var panel = document.createElement('section');
      panel.className = 'uipp-upgrade-estimates';
      panel.hidden = true;
      var title = document.createElement('h3');
      title.textContent = window._translate('PLAN_TIMING');
      var list = document.createElement('ul');
      panel.append(title, list);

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
        panel.hidden = !menu.offsetWidth || !wrapper.offsetHeight || !content.getClientRects().length ||
          getComputedStyle(content).visibility !== 'visible';
        placePanel();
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

      closeTimingPanel = function () {
        changes.disconnect();
        size.disconnect();
        window.removeEventListener('resize', syncVisibility);
        window.removeEventListener('scroll', placePanel);
        panel.remove();
        updateTiming = null;
        closeTimingPanel = null;
      };
      syncVisibility();

      updateTiming = function () {
        var now = Date.now();
        var planetId = document.querySelector('meta[name=ogame-planet-id]')?.content;
        var slot = planner.queueSlot(planner.queueTimings(), technologyId, planetId, now);
        var estimate = planner.startEstimate(planner.snapshot(resources, now, true), costs, slot.seconds);
        var tile = document.querySelector('.technology[data-technology="' + technologyId + '"]');
        var unavailable = tile?.dataset.status === 'off' || tile?.classList.contains('off');
        var lines = technologyId > 0 && !unavailable ? view.timingLines(estimate, slot, now) : [view.ready(estimate.ready, now)];
        if (!unavailable && duration !== null && Number.isFinite(estimate.seconds)) {
          lines.push(view.finish(estimate.seconds + duration, now));
        }
        list.replaceChildren(...lines.map(function (line) {
          var item = document.createElement('li');
          item.textContent = line;
          return item;
        }));
      }
      updateTiming();
    }

    function _addProductionMaximumBuildableTextHelper (costs, balances) {
      var $amount = null;
      $amount = $('#technologydetails .content .information .build_amount > label:not(.enhanced)');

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
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
