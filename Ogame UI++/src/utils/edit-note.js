(() => {
  'use strict';
  window._editNote = function _editNote (galaxy, system, position, text) {
    window.config.planetNotes = window.config.planetNotes || {};
    var key = galaxy + ':' + system + ':' + position;
    window.config.planetNotes[key] = text;
    window._saveConfig();
  };
})();
