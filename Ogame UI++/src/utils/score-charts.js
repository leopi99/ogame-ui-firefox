var fn = function () {
  'use strict';

  const colors = ['#d4ad3f', '#3aa272', '#dc5b55'];
  const keys = ['e', 'r', 'm'];
  const total = values => values.reduce((sum, value) => sum + value, 0);
  const score = value => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, number) : 0;
  };

  function svg (tag, attributes, label) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    if (label !== undefined) node.textContent = label;
    return node;
  }

  function chart (container, width, height, label) {
    const node = svg('svg', {
      viewBox: '0 0 ' + width + ' ' + height, width: '100%', height, role: 'img', 'aria-label': label
    });
    container.replaceChildren(node);
    return node;
  }

  function renderHistory (container, history) {
    const points = Object.values(history)
      .filter(day => Number.isFinite(day.t) && Number.isFinite(new Date(day.t).getTime()))
      .sort((a, b) => a.t - b.t);
    const graph = chart(container, 420, 200, window._translate('POINTS'));
    if (!points.length) return;

    const left = 44;
    const right = 404;
    const top = 12;
    const bottom = 175;
    const start = points[0].t;
    const span = points.at(-1).t - start;
    const max = points.reduce((largest, day) => Math.max(largest, total(keys.map(key => score(day[key])))), 1);
    const x = time => span ? left + (time - start) / span * (right - left) : left;
    const y = value => bottom - value / max * (bottom - top);
    const locale = window._getUippLanguage();
    const label = { fill: '#a9bacb', 'font-size': 11 };

    for (let index = 0; index <= 4; index++) {
      const value = max * index / 4;
      const lineY = y(value);
      graph.append(
        svg('line', { x1: left, y1: lineY, x2: right, y2: lineY, stroke: '#354455' }),
        svg('text', { ...label, x: left - 5, y: lineY + 4, 'text-anchor': 'end' }, window.uipp_scoreHumanReadable(value))
      );
    }
    const dates = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
    const dateTicks = Math.min(points.length - 1, 4);
    for (let index = 0; index <= dateTicks; index++) {
      const time = points[dateTicks ? Math.round((points.length - 1) * index / dateTicks) : 0].t;
      graph.append(svg('text', { ...label, x: x(time), y: 193, 'text-anchor': 'middle' }, dates.format(time)));
    }

    keys.forEach((key, index) => {
      const positions = points.map(day => x(day.t) + ',' + y(total(keys.slice(index).map(key => score(day[key])))));
      positions.push(x(points.at(-1).t) + ',' + bottom, x(start) + ',' + bottom);
      graph.append(svg('polygon', { points: positions.join(' '), fill: colors[index], 'fill-opacity': 0.72 }));
    });
  }

  function renderSplit (container, current) {
    const names = ['IDLES_ECONOMY_POINTS', 'STATS_RESEARCH_POINTS', 'IDLES_MILITARY_POINTS'].map(key => window._translate(key));
    const graph = chart(container, 170, 170, names.join(' / '));
    const scores = [current.economyScore, current.researchScore, current.militaryScore].map(score);
    const sum = total(scores);
    if (!(sum > 0)) return;

    let offset = 0;
    scores.forEach((value, index) => {
      if (!value) return;
      const length = 100 * value / sum;
      const segment = svg('circle', {
        cx: 85, cy: 85, r: 74, fill: 'none', stroke: colors[index], 'stroke-width': 12,
        pathLength: 100, 'stroke-dasharray': length + ' ' + (100 - length),
        'stroke-dashoffset': -offset, transform: 'rotate(-90 85 85)'
      });
      segment.append(svg('title', {}, names[index] + ' · ' + window.uipp_scoreHumanReadable(value)));
      graph.append(segment);
      offset += length;
    });
  }

  window._renderScoreCharts = function (historyChart, splitChart, history, scores) {
    renderHistory(historyChart, history);
    renderSplit(splitChart, scores);
  };
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
