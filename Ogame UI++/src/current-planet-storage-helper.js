var fn = function () {
  'use strict';
  window._addCurrentPlanetStorageHelper = function _addCurrentPlanetStorageHelper () {
    var resources = window._getCurrentPlanetResources();
    var resourcesArr = ['metal', 'crystal', 'deuterium'];
    var resourceBar = resources && window.uipp_readResourceBar();

    if (resources) {
      resourcesArr.forEach(function (resource) {
        // indicates storage left (in time)
        $('#' + resource + '_box .value').append([
          '<br>',
          '<span class="enhancement storageleft">',
          window._time((resources[resource].max - resources[resource].now) / resources[resource].prod, -1),
          '</span>'
        ].join(''));

        // add indicators to tooltip
        var tooltip = resourceBar?.[resource]?.tooltip;
        if (typeof tooltip !== 'string') {
          return;
        }

        var tempTooltip = tooltip.replace(
          '</table>',
          [
            '<tr class="enhancement">',
            '<th>' + window._translate('CURRENT_STORAGE_TIME') + ' :</th>',
            '<td>' + window._time((resources[resource].max - resources[resource].now) / resources[resource].prod, -1) + '</td>',
            '</tr>',
            '<tr class="enhancement">',
            '<th>' + window._translate('TOTAL_STORAGE_TIME') + ' :</th>',
            '<td>' + (window._time(resources[resource].max / resources[resource].prod).length > 0 ? window._time(resources[resource].max / resources[resource].prod) : '') + '</td>',
            '</tr>',
            '</table>'
          ].join('')
        );

        window.changeTooltip($('#' + resource + '_box'), tempTooltip);
      });
    }
  };
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
