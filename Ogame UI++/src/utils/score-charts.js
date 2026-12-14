var fn = function () {
  'use strict';

  const series = [
    { history: 'e', snapshot: 'economyScore', label: 'IDLES_ECONOMY_POINTS', color: '#d4ad3f' },
    { history: 'r', snapshot: 'researchScore', label: 'STATS_RESEARCH_POINTS', color: '#3aa272' },
    { history: 'm', snapshot: 'militaryScore', label: 'IDLES_MILITARY_POINTS', color: '#dc5b55' }
  ];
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

  function chart (titleKey, kind, width, height) {
    const label = window._translate(titleKey);
    const figure = document.createElement('figure');
    figure.className = 'uipp-score-chart uipp-score-chart-' + kind;
    const caption = document.createElement('figcaption');
    caption.textContent = label;
    const graph = svg('svg', {
      viewBox: '0 0 ' + width + ' ' + height, width: '100%', height, role: 'img', 'aria-label': label
    });
    figure.append(caption, graph);
    return { figure, graph };
  }

  function renderHistory (graph, history) {
    const points = Object.values(history)
      .filter(day => Number.isFinite(day.t) && Number.isFinite(new Date(day.t).getTime()))
      .sort((a, b) => a.t - b.t);
    if (!points.length) return;

    const left = 44;
    const right = 404;
    const top = 12;
    const bottom = 175;
    const start = points[0].t;
    const span = points.at(-1).t - start;
    const max = points.reduce((largest, day) => Math.max(largest, total(series.map(item => score(day[item.history])))), 1);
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

    series.forEach((item, index) => {
      const lower = points.map(day => total(series.slice(index + 1).map(entry => score(day[entry.history]))));
      const upperEdge = points.map((day, point) => x(day.t) + ',' + y(lower[point] + score(day[item.history])));
      const lowerEdge = points.map((day, point) => x(day.t) + ',' + y(lower[point])).reverse();
      const band = svg('polygon', { points: [...upperEdge, ...lowerEdge].join(' '), fill: item.color, 'fill-opacity': 0.85 });
      band.append(svg('title', {}, window._translate(item.label)));
      graph.append(band);
    });
  }

  function renderSplit (graph, current) {
    const scores = series.map(item => score(current[item.snapshot]));
    const sum = total(scores);
    if (!(sum > 0)) return;

    let offset = 0;
    scores.forEach((value, index) => {
      if (!value) return;
      const length = 100 * value / sum;
      const item = series[index];
      const segment = svg('circle', {
        cx: 85, cy: 85, r: 74, fill: 'none', stroke: item.color, 'stroke-width': 12,
        pathLength: 100, 'stroke-dasharray': length + ' ' + (100 - length),
        'stroke-dashoffset': -offset, transform: 'rotate(-90 85 85)'
      });
      segment.append(svg('title', {}, window._translate(item.label) + ' · ' + window.uipp_scoreHumanReadable(value)));
      graph.append(segment);
      offset += length;
    });
  }

  function legend () {
    const list = document.createElement('ul');
    list.className = 'uipp-score-legend';
    list.setAttribute('aria-label', window._translate('STATS_SCORE_LEGEND'));
    for (const { label, color } of series) {
      const entry = document.createElement('li');
      const swatch = document.createElement('span');
      swatch.className = 'uipp-score-swatch';
      swatch.style.backgroundColor = color;
      swatch.setAttribute('aria-hidden', 'true');
      entry.append(swatch, window._translate(label));
      list.append(entry);
    }
    return list;
  }

  window._renderScoreCharts = function (container, history, scores) {
    const timeline = chart('STATS_SCORE_TREND', 'history', 420, 200);
    const breakdown = chart('STATS_SCORE_SPLIT', 'split', 170, 170);
    renderHistory(timeline.graph, history);
    renderSplit(breakdown.graph, scores);
    container.replaceChildren(legend(), timeline.figure, breakdown.figure);
  };
};

var script = document.createElement('script');
script.textContent = '(' + fn + ')()';
(document.head || document.documentElement).appendChild(script);
script.parentNode.removeChild(script);
