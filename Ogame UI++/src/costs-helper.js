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

    var element = '#technologydetails_content .content';

    window._enhanceOnceOnDomChange (element, function () {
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
      if (window.config.features.nextbuilds) planner.observe($detail[0], costs);
      if (resNames.some(res => costs[res] > 0)) {

        if (window.config.features.missingresources) {
          _addRessourceCountHelper($costs);
          _addProductionBuildableInTextHelper($detail, balances, costs, now);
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

    function _addProductionBuildableInTextHelper ($detail, balances, costs, now) {
      if ($detail.find('#build_amount, .build_amount').length) return;
      var $list = $detail.find('.information > ul').first();
      $list.find('.uipp-upgrade-estimate').remove();

      var result = planner.availability(balances, costs);
      var text = window.uipp_upgradePlannerView.ready(result, now);
      $list.append($('<li class="enhancement uipp-upgrade-estimate">').text(text));
      var time = planner.duration($detail.find('.build_duration time').attr('datetime'));
      if (time !== null && Number.isFinite(result.seconds)) {
        $list.append($('<li class="enhancement uipp-upgrade-estimate">')
          .text(window.uipp_upgradePlannerView.finish(result.seconds + time, now)));
      }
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
