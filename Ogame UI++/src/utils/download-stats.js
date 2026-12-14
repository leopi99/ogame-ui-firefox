var fn = function () {
  'use strict';

  window._downloadStatsImage = async function (planets, totals) {
    const resources = ['metal', 'crystal', 'deuterium'];
    const language = window._getUippLanguage();
    const t = window._translate;
    const date = new Date();
    const rows = [
      [t('PLAN_PLANET'), ...resources.map(resource => t('UNIT_' + resource.toUpperCase()))],
      ...planets.map((planet, index) => ['P' + (index + 1), ...resources.map(resource => planet.resources[resource]?.prod)]),
      [t('STATS_DOWNLOAD_TOTAL'), ...resources.map(resource => totals[resource])]
    ];

    const canvas = document.createElement('canvas');
    const width = 720;
    const padding = 22;
    const rowHeight = 32;
    const header = 92;
    const height = header + rows.length * rowHeight + padding;
    canvas.width = width * 2;
    canvas.height = height * 2;
    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);
    ctx.fillStyle = '#101923';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#e8eef5';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(t('MENU_STATS'), padding, 34);
    ctx.fillStyle = '#a9bacb';
    ctx.font = '14px sans-serif';
    ctx.fillText(date.toLocaleDateString(language) + ' · ' + t('STATS_PRODUCTION_HOUR'), padding, 60);

    const columnWidth = (width - 2 * padding) / resources.length;
    rows.forEach((row, index) => {
      const y = header + rowHeight * index;
      const heading = index === 0;
      const total = index === rows.length - 1;
      ctx.fillStyle = heading || total ? '#25384c' : (index % 2 ? '#182633' : '#101923');
      ctx.fillRect(padding, y - 21, width - 2 * padding, rowHeight);
      ctx.fillStyle = '#e8eef5';
      ctx.font = (heading || total ? 'bold ' : '') + '14px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(row[0], padding + 10, y);
      ctx.textAlign = 'right';
      row.slice(1).forEach((value, column) => {
        const label = heading ? value : (Number.isFinite(value) ? Math.floor(value * 3600).toLocaleString(language) : '—');
        ctx.fillText(label, padding + (column + 1) * columnWidth - 10, y, columnWidth - 24);
      });
    });

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('PNG rendering failed');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ogame-colony-ledger-stats-' + date.toISOString().slice(0, 10) + '.png';
    document.body.append(link);
    try {
      link.click();
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  };
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
