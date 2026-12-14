var fn = function () {
  'use strict';
  window._setTradeRate = function _setTradeRate (i, n) {
    if (isNaN(Number(n.replace(',', '.')))) {
      return;
    }

    window.config.tradeRate[i] = Number(n.replace(',', '.'));
    window._saveConfig();
  };

  window._addTabSettings = function _addTabSettings () {
    var $menuEntry = $('<li class="settings enhanced"><span class="menu_icon"><div class="menuImage alliance"></div></span><a class="menubutton" href="#" accesskey="" target="_self"><span class="textlabel enhancement">OGame Colony Ledger</span></a></li>');
    $('#menuTable').append($menuEntry);
    $menuEntry.click(function () {
      var $wrapper = window._onMenuClick('settings');
      if (!$wrapper) return;
      renderSettings($wrapper);
      window._insertHtml($wrapper);
    });

    function renderSettings ($wrapper) {
      // trade rate window.config
      $wrapper.append($([
        '<div style="padding: 10px 0" class="clearfix">',
        '<div style="float: left; line-height: 32px;padding-right: 10px;">' + window._translate('TRADE_RATE') + ' : ' + '</div>',
        '<div>',
        '<div class="resourceIcon metal" style="margin-top: -3px"></div>',
        '<input type="text" value="' + window.config.tradeRate[0] + '" style="width:30px; float: left; margin-right: 10px" onchange="_setTradeRate(0, this.value)"/>',
        '<div class="resourceIcon crystal" style="margin-top: -3px"></div>',
        '<input type="text" value="' + window.config.tradeRate[1] + '" style="width:30px; float: left; margin-right: 10px" onchange="_setTradeRate(1, this.value)"/>',
        '<div class="resourceIcon deuterium" style="margin-top: -3px"></div>',
        '<input type="text" value="' + window.config.tradeRate[2] + '" style="width:30px; float: left;" onchange="_setTradeRate(2, this.value)"/>',
        '</div>',
        '</div>'
      ].join('')));

      // language config
      $wrapper.append($([
        '<div style="padding: 10px 0" class="clearfix">',
        '<div style="float: left; line-height: 32px;padding-right: 10px;">' + window._translate('LANGUAGE') + ' : ' + '</div>',
        '<div>',
        '<select id="uipp-language" onchange="uipp_setLanguage()" style="visibility:visible;font-size:13px;vertical-align:-8px;">',
        '<option value="">' + window._translate('LANGUAGE_AUTOMATIC') + '</option>',
        '<option value="en" ' + (window.config.language === 'en' ? 'selected' : '') + '>English</option>',
        '<option value="fr" ' + (window.config.language === 'fr' ? 'selected' : '') + '>Français</option>',
        '<option value="de" ' + (window.config.language === 'de' ? 'selected' : '') + '>Deutsch</option>',
        '<option value="es" ' + (window.config.language === 'es' ? 'selected' : '') + '>Español</option>',
        '<option value="it" ' + (window.config.language === 'it' ? 'selected' : '') + '>Italiano</option>',
        '<option value="tr" ' + (window.config.language === 'tr' ? 'selected' : '') + '>Türk</option>',
        '<option value="pl" ' + (window.config.language === 'pl' ? 'selected' : '') + '>Polski</option>',
        '</select>',
        '</div>',
        '</div>'
      ].join('')));

      window.uipp_setLanguage = function () {
        var lang = $('#uipp-language')[0].value || null;
        window.config.language = lang;
        window._saveConfig();
        document.querySelectorAll('#menuTable [data-uipp-menu-label]').forEach(label => {
          label.textContent = window._translate(label.dataset.uippMenuLabel);
        });
        $wrapper.empty();
        renderSettings($wrapper);
        $wrapper.find('#uipp-language').trigger('focus');
      };

      // features config
      window._toggleFeature = function _toggleFeature (key, element) {
        if (window.config.features[key]) {
          $(element).css('opacity', '0.4');
          window.config.features[key] = false;
        } else {
          $(element).css('opacity', '1');
          window.config.features[key] = true;
        }

        window._saveConfig();
      };

      var $featurewrapper = $('<div style="margin-top:50px;text-align:center;"></div>');
      for (var featureKey in window.config.features) {
        if (!window.uipp_images.features[featureKey]) continue;
        $featurewrapper.append($([
          '<img src="' + window.uipp_images.features[featureKey] + '"',
          'style="width:100px;height:100px;margin:10px;cursor:pointer;',
          'opacity:' + (window.config.features[featureKey] ? '1' : '0.4') + ';"',
          'onclick="_toggleFeature(\'' + featureKey + '\', this)"/>'
        ].join('')));
      }
      $wrapper.append($featurewrapper);

      // Troubleshooting
      var $resetWrapper = $('<div><hr style="border-color: #222;margin: 2em 0 0.5em">' +
                            '<span style="font-size: 1.3em;">' + window._translate('TROUBLESHOOTING') + '</span></div>');
      $resetWrapper.append('<div style="margin-top: 10px; color: gray; text-align: justify;">' + window._translate('RESET_ALL_TEXT') + '<br><br>');
      window._translate('RESET_ALL_TEXT');
      [
        ['all', window._translate('RESET_ALL')],
        ['history', window._translate('RESET_HISTORY')],
        ['notes', window._translate('RESET_NOTES')],
        ['planet-info', window._translate('RESET_PLANETINFO')]
      ].forEach(function (choice, i) {
        var $checkbox = $('<div style="margin-left: 18px;' + (i === 0 ? 'margin-bottom:2em' : '') + '"> </div>')
        .data('name', choice[0])
        .append('<input type="checkbox" class="resetChoice" id="reset-' + choice[0] + '">')
          .append('<label style="position: relative; top: -3px" for="reset-' + choice[0] + '">' + choice[1] + '</label>')
          .find('input').css({
            'padding': '0.5em',
            'cursor': 'pointer',
            'margin-left': '-17px' }).end()
          .change(function () {
            if (i === 0) {
              var checkAll = $(this).find('.resetChoice:checked').length;
              if (checkAll) {
                $resetWrapper.find('.resetChoice').prop('checked', true);
              } else {
                $resetWrapper.find('.resetChoice').prop('checked', false);
              }
            }
            // enable 'Reset' button if any checkbox is selected
            $resetButton.find('a').attr('disabled', $('.resetChoice:checked').length === 0);
          });
        $resetWrapper.append($checkbox);
      });

      // add 'Reset' button
      var $resetButton = $('<div style="text-align: center; margin-top: 15px"><a href="#" class="btn_blue" data-uipp-production-reset style="width:100px" disabled="true">' + window._translate('RESET') + '</a></div>');
      var $resetStatus = $('<p class="uipp-production-note" role="status" data-uipp-reset-status>').attr({
        'data-success': window._translate('RESET_PRODUCTION_SUCCESS'),
        'data-failure': window._translate('RESET_PRODUCTION_ERROR')
      });
      $resetButton.find('a').click(function (event) {
        event.preventDefault();
        var choices = $resetWrapper.find('.resetChoice:checked');
        if (!choices.length) return;
        if ($resetWrapper.find('#reset-all').is(':checked')) {
          window._resetConfig();
          window._initializeUippConfig();
        } else {
          choices.each(function () {
            switch ($(this).parent().data('name')) {
              case 'history': delete window.config.history; break;
              case 'notes': delete window.config.planetNotes; break;
              case 'planet-info': window.config.players = {}; delete window.config.lastPlayersUpdate; break;
            }
          });
          window._saveConfig();
        }
        $resetWrapper.find('.resetChoice').prop('checked', false);
        $resetButton.find('a').attr('disabled', true);
      });

      $resetWrapper.append($resetButton);
      $resetWrapper.append($resetStatus);
      $wrapper.append($resetWrapper);
    }
  };
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
