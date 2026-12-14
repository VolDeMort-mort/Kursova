(() => {
  const width = 320;
  const height = 250;
  const colors = { friend: '#4a93b2', hostile: '#c74848', neutral: '#80ad87', unknown: '#dbad12' };
  const groups = [['friend', 'Свої'], ['hostile', 'Противник'], ['neutral', 'Нейтральні'], ['unknown', 'Невідомі']];
  const rect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
  const point = (x, y, color) => `<circle cx="${x}" cy="${y}" r="4" fill="${color}" stroke="white" stroke-width="1.2"/>`;
  const line = (x1, y1, x2, y2, stroke = '#dbe5eb') =>
    `<path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="${stroke}"/>`;
  const escapeText = (value) => String(value).replace(/[&<>]/g, (char) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]);
  const label = (x, y, value, anchor = 'start', strong = false) =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${strong ? '#203c50' : '#496071'}" font-size="10" font-weight="${strong ? 650 : 400}">${escapeText(value)}</text>`;
  const tick = (value) => Number(value.toFixed(1)).toLocaleString('uk-UA');
  const legend = () => groups.map(([key, name], index) => {
    const x = [9, 60, 140, 230][index];
    return point(x + 4, 235, colors[key]) + label(x + 12, 239, name);
  }).join('');
  const wrap = (body) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" font-family="system-ui">${rect(0, 0, width, height, '#fff')}${body}</svg>`,
  );
  const empty = wrap('<rect x="14" y="14" width="292" height="222" rx="10" fill="#f4f8fa" stroke="#dbe5eb" stroke-dasharray="4 4"/>'
    + label(160, 127, 'Для цієї діаграми ще немає даних', 'middle', true));

  const ramp = (value) => {
    const stops = [[10, 23, 44], [24, 94, 142], [40, 167, 158], [250, 219, 113]];
    const t = Math.max(0, Math.min(1, value)) * (stops.length - 1);
    const low = Math.min(stops.length - 2, Math.floor(t));
    const mix = t - low;
    const rgb = stops[low].map((v, index) => Math.round(v + (stops[low + 1][index] - v) * mix));
    return `rgb(${rgb.join(',')})`;
  };

  function heatmap(rows, columns, xLabel, yLabel, xTicks = [], yTicks = []) {
    if (!rows.length || !columns) return empty;
    const cellWidth = 262 / columns;
    const cellHeight = 148 / rows.length;
    const cells = rows.map((row, y) => row.slice(0, columns).map((value, x) =>
      rect(43 + x * cellWidth, 20 + y * cellHeight, cellWidth + 0.1, cellHeight + 0.1,
        ramp(value))).join('')).join('');
    const xScale = xTicks.map((value, index) => {
      const x = 43 + 262 * index / Math.max(1, xTicks.length - 1);
      return line(x, 168, x, 172) + label(x, 184, value, 'middle');
    }).join('');
    const yScale = yTicks.map((value, index) =>
      label(39, 24 + 144 * index / Math.max(1, yTicks.length - 1), value, 'end')).join('');
    const key = label(43, 233, 'Інтенсивність', 'start', true)
        + Array.from({ length: 36 }, (_, i) => rect(124 + i * 3, 224, 3.2, 9, ramp(i / 35))).join('')
        + label(240, 232, '0 → 1');
    return wrap(cells + xScale + yScale + label(174, 202, xLabel, 'middle', true)
      + label(4, 13, yLabel, 'start', true) + key);
  }

  function polar(tracks, angleKey, plotRange) {
    if (!tracks.length) return empty;
    const circle = (r) => `<circle cx="160" cy="108" r="${r}" fill="none" stroke="#bbc8bd" stroke-dasharray="2 2"/>`;
    const polarPoint = (r, angle) => [160 + r * Math.sin(angle), 108 - r * Math.cos(angle)].join(' ');
    let content = `<circle cx="160" cy="108" r="76" fill="${plotRange ? '#eff3ea' : '#fbfcf9'}"/>`
      + [25, 50, 75].map(circle).join('')
      + Array.from({ length: 8 }, (_, i) => {
        const angle = i * Math.PI / 4;
        return line(160, 108, 160 + 75 * Math.sin(angle), 108 - 75 * Math.cos(angle));
      }).join('')
      + label(160, 24, 'Пн', 'middle', true) + label(245, 112, 'Сх', 'middle', true)
      + label(160, 199, 'Пд', 'middle', true) + label(75, 112, 'Зх', 'middle', true);
    if (plotRange) {
      const max = Math.max(1, ...tracks.map((track) => track.range_km));
      content += tracks.map((track) => {
        const angle = track[angleKey] * Math.PI / 180;
        const radius = 75 * track.range_km / max;
        return point(160 + radius * Math.sin(angle), 108 - radius * Math.cos(angle), colors[track.aff]);
      }).join('') + '<path d="M160 103l5 9h-10z" fill="#263d3b"/>'
        + [25, 50, 75].map((r) => label(165 + r * 0.62, 111 + r * 0.68, `${tick(max * r / 75)} км`)).join('')
        + label(160, 216, `Об’єкти · ${tracks.length}`, 'middle');
    } else {
      const bins = Array.from({ length: 16 }, () => ({}));
      for (const track of tracks) {
        const bin = bins[Math.floor(((track[angleKey] + 11.25) % 360) / 22.5)];
        bin[track.aff] = (bin[track.aff] ?? 0) + 1;
      }
      const max = Math.max(1, ...bins.map((bin) => Object.values(bin).reduce((sum, count) => sum + count, 0)));
      content += bins.map((bin, index) => {
        let radius = 0;
        return groups.filter(([aff]) => bin[aff]).map(([aff]) => {
          const count = bin[aff];
          const length = 75 * count / max;
          const start = index * Math.PI / 8 - Math.PI / 16;
          const end = start + Math.PI / 8;
          const outer = radius + length;
          const inner = radius ? ` L${polarPoint(radius, end)} A${radius} ${radius} 0 0 0 ${polarPoint(radius, start)}` : ' L160 108';
          const bar = `<path d="M${polarPoint(outer, start)} A${outer} ${outer} 0 0 1 ${polarPoint(outer, end)}${inner} Z" fill="${colors[aff]}" stroke="#fff" stroke-width=".65"/>`;
          radius += length;
          return bar;
        }).join('');
      }).join('') + label(160, 216, `Максимум у секторі · ${max}`, 'middle');
    }
    return wrap(content + legend());
  }

  function surfaceWaterfall(history) {
    if (!history.length) return empty;
    const rows = history.slice(-32).reverse();
    const cell = 264 / 72;
    const rowHeight = 145 / 32;
    const cells = rows.map((objects, row) => {
      const bins = Array.from({ length: 72 }, () => []);
      for (const { bearing_deg, aff } of objects) bins[Math.floor((bearing_deg % 360) / 5)].push(aff);
      return bins.map((affiliations, index) => {
        const dominant = ['hostile', 'unknown', 'friend', 'neutral'].find((aff) => affiliations.includes(aff));
        return dominant ? rect(44 + index * cell, 20 + row * rowHeight, cell - 0.35, rowHeight - 0.5, colors[dominant]) : '';
      }).join('');
    }).join('');
    return wrap(rect(44, 20, 264, 145, '#edf1eb') + cells
      + label(39, 25, 'зараз', 'end') + label(39, 165, 'раніше', 'end')
      + ['0°', '90°', '180°', '270°', '360°'].map((value, index) =>
        label(44 + 264 * index / 4, 181, value, 'middle')).join('')
      + label(176, 204, 'Азимут · найновіший кадр угорі', 'middle', true) + legend());
  }

  function scatter(values, xLabel, yLabel, ranges = [], depth = false) {
    if (!values.length) return empty;
    const xMax = Math.max(1, ...values.map(([x]) => x), ...ranges.map(([x, , w]) => x + w));
    const yMax = Math.max(1, ...values.map(([, y]) => y), ...ranges.map(([, y, , h]) => y + h));
    const xAt = (x) => 43 + x / xMax * 254;
    const yAt = (y) => depth ? 26 + y / yMax * 152 : 178 - y / yMax * 152;
    const grid = Array.from({ length: 5 }, (_, i) => {
      const x = xAt(xMax * i / 4);
      const y = yAt(yMax * i / 4);
      return line(x, 26, x, 178) + line(43, y, 297, y)
        + label(x, 193, tick(xMax * i / 4), 'middle')
        + label(38, y + 3, tick(yMax * i / 4), 'end');
    }).join('');
    return wrap(rect(43, 26, 254, 152, '#f4f8fa') + grid
      + ranges.map(([x, y, w, h, color]) => `<rect x="${xAt(x)}" y="${Math.min(yAt(y), yAt(y + h))}" width="${Math.max(2, xAt(x + w) - xAt(x))}" height="${Math.max(2, Math.abs(yAt(y + h) - yAt(y)))}" fill="${color}" fill-opacity="0.12" stroke="${color}" stroke-dasharray="4 2"/>`).join('')
      + values.map(([x, y, color]) => point(xAt(x), yAt(y), color)).join('')
      + label(170, 211, xLabel, 'middle', true) + label(10, 15, yLabel, 'start', true) + legend());
  }

  window.seaEmptyChart = empty;

  function series(points, xTitle, yTitle, { depth = false, color = '#237595', limit } = {}) {
    if (!points.length) return empty;
    const [xMin, xMax] = [points[0][0], Math.max(points[0][0] + 1, points.at(-1)[0])];
    const yMin = Math.min(0, ...points.map(([, value]) => value));
    const yMax = Math.max(yMin + 0.1, ...points.map(([, value]) => value), limit ?? 0);
    const xAt = (x) => 45 + (x - xMin) / (xMax - xMin) * 252;
    const yAt = (y) => depth ? 28 + (y - yMin) / (yMax - yMin) * 158 : 186 - (y - yMin) / (yMax - yMin) * 158;
    const grid = Array.from({ length: 5 }, (_, index) => {
      const x = xMin + (xMax - xMin) * index / 4;
      const y = yMin + (yMax - yMin) * index / 4;
      return line(xAt(x), 28, xAt(x), 186) + line(45, yAt(y), 297, yAt(y))
        + label(xAt(x), 201, tick(x), 'middle') + label(41, yAt(y) + 3, tick(y), 'end');
    }).join('');
    const dots = points.map(([x, y]) => `${xAt(x)},${yAt(y)}`);
    const area = depth
      ? `<polygon points="${dots.join(' ')} ${xAt(points.at(-1)[0])},186 ${xAt(points[0][0])},186" fill="#b6d5d7" fill-opacity=".62"/>`
      : '';
    const trace = dots.length === 1
      ? point(xAt(points[0][0]), yAt(points[0][1]), color)
      : `<polyline points="${dots.join(' ')}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>`;
    const threshold = limit === undefined ? '' :
      `<path d="M45 ${yAt(limit)}H297" stroke="#a66b0d" stroke-dasharray="4 3"/>`
      + label(294, yAt(limit) - 5, 'поріг 2 с', 'end');
    return wrap(rect(45, 28, 252, 158, depth ? '#e7f3f6' : '#f4f8fa') + grid + area + threshold + trace
      + label(45, 16, yTitle, 'start', true) + label(171, 226, xTitle, 'middle', true));
  }

  function bars(entries) {
    if (!entries.length) return empty;
    const top = entries.slice(0, 8);
    const max = Math.max(1, ...top.map(([, count]) => count));
    return wrap(top.map(([name, count], index) => {
      const y = 17 + index * 27;
      const width = 126 * count / max;
      const shortName = name.length > 24 ? name.slice(0, 23) + '…' : name;
      return label(8, y + 10, shortName)
        + rect(151, y, 126, 12, '#e8f0f2')
        + rect(151, y, width, 12, '#43938e')
        + label(298, y + 10, count, 'end', true);
    }).join(''));
  }

  function dashboardChart(feed, tab, tracks) {
    const frames = feed.frameHistory ?? [];
    const environment = feed.settings?.environment;
    const rows = environment?.conditions ?? [];
    switch (tab) {
      case 'types': {
        const counts = new Map();
        for (const { kind_label } of tracks) counts.set(kind_label, (counts.get(kind_label) ?? 0) + 1);
        return bars([...counts].sort(([a, n], [b, m]) => m - n || a.localeCompare(b, 'uk')));
      }
      case 'activity':
        return series(frames.map(({ time, count }) => [(time - frames[0].time) / 60000, count]),
          'Час від початку вікна, хв', 'Об’єкти');
      case 'coastalProfile':
        return series(environment?.coastal_profile ?? [], 'Відстань від берега, км', 'Глибина, м', { depth: true });
      case 'channelProfile':
        return series(environment?.channel_section ?? [], 'Відстань поперек каналу, м', 'Глибина, м', { depth: true });
      case 'waterLevel':
        return series(rows.map(([hour, level]) => [hour, level]), 'Година сценарію', 'Рівень води, м');
      case 'wind':
        return series(rows.map(([hour, , wind]) => [hour, wind]), 'Година сценарію', 'Швидкість вітру, м/с');
      case 'waves':
        return series(rows.map(([hour, , , waves]) => [hour, waves]), 'Година сценарію', 'Висота хвиль, м');
      case 'freshness': {
        const bins = [['до 1 с', 0], ['1–3 с', 0], ['3–10 с', 0], ['10 с і більше', 0]];
        const now = performance.now();
        for (const { received = now } of feed.tracks.values()) {
          const age = (now - received) / 1000;
          bins[age < 1 ? 0 : age < 3 ? 1 : age < 10 ? 2 : 3][1]++;
        }
        return tracks.length ? bars(bins) : empty;
      }
      case 'frameInterval':
        return series(frames.flatMap(({ interval }, index) => interval === null ? [] : [[index + 1, interval]]),
          'Кадр у поточному вікні', 'Інтервал між кадрами, с', { limit: 2 });
      case 'interruptions': {
        let total = 0;
        return series(frames.map(({ interval }, index) => [index + 1, total += Number(interval > 2)]),
          'Кадр у поточному вікні', 'Кількість пропусків', { color: '#a66b0d' });
      }
      case 'events': {
        const labels = { new: 'Поява', info: 'Інформаційні', threat: 'Попередження' };
        const bins = Object.entries(labels).map(([kind, name]) =>
          [name, feed.events.filter((event) => event.kind === kind).length]);
        return feed.events.length ? bars(bins) : empty;
      }
      default:
        return undefined;
    }
  }

  window.renderSeaChart = (feed, tab) => {
    const tracks = [...feed.tracks.values()].map(({ track }) => track);
    const surface = tracks.filter((track) => track.layer === 'surface');
    const sub = tracks.filter((track) => track.layer === 'subsurface');
    const dashboard = dashboardChart(feed, tab, tracks);
    if (dashboard) return dashboard;
    if (tab === 'seaThreat') return polar(surface, 'bearing_deg', false);
    if (tab === 'seaCourse') return polar(surface, 'hdg_deg', false);
    if (tab === 'seaPpi') return polar(surface, 'bearing_deg', true);
    if (tab === 'seaWaterfall') return surfaceWaterfall(feed.surfaceHistory);
    if (tab === 'subBtr') {
      const config = feed.settings?.btr;
      const ticks = config ? [0, 0.25, 0.5, 0.75, 1].map((fraction) =>
        `${tick(config.az0_deg + fraction * config.bins * config.step_deg)}°`) : [];
      return heatmap(feed.btr, config?.bins, 'Пеленг', 'Час ↓', ticks);
    }
    if (tab === 'signal') {
      if (feed.signalType !== 'doppler') {
        const config = feed.settings?.lofar;
        const ticks = config ? [0, 0.25, 0.5, 0.75, 1].map((fraction) => tick(fraction * config.fmax_hz)) : [];
        return heatmap(feed.signal, config?.bins, 'Частота, Гц', 'Час ↓', ticks);
      }
      const rows = (feed.signal[0] ?? []).map((_, index) => feed.signal.map((column) => column[index]));
      const vmax = feed.settings?.doppler?.vmax_ms;
      const duration = feed.signal.length * (feed.settings?.doppler?.col_s ?? 0);
      return heatmap(rows, feed.signal.length, 'Час, с', 'м/с',
        [tick(-duration), tick(-duration / 2), '0'], vmax ? ['+' + tick(vmax), '0', tick(-vmax)] : []);
    }
    if (tab === 'subDepth') {
      const selected = sub.find(({ id }) => id === feed.selectedId);
      if (!selected?.depth_m) return empty;
      const [low, high] = selected.depth_m;
      const [near, far] = selected.range_span_km ?? [selected.range_km, selected.range_km];
      return scatter([[selected.range_km, (low + high) / 2, colors[selected.aff]]],
        'Дальність, км', 'Глибина, м', [[near, low, far - near, high - low, colors[selected.aff]]], true);
    }
    const candidates = tab === 'subCpa' ? sub : surface;
    const values = candidates.filter(({ analysis }) => analysis?.tcpa_min > 0);
    return scatter(values.map(({ analysis, aff }) => [analysis.tcpa_min, analysis.cpa_km, colors[aff]]),
      'Час до зближення, хв', 'Дальність, км');
  };
})();
