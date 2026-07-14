/**
 * timeseries-dashboard.js — reusable sensor→timeline+safe-band+alert-markers component.
 *
 * Built here for ColdWatch; WattWise (energy sensing) reuses it unchanged (see README §Skills
 * & tooling: "ColdWatch and WattWise both are sensor → timeseries → dashboard"). Deliberately
 * hand-rolled SVG rather than a Chart.js CDN dependency: the portfolio's convention is
 * self-contained, click-to-try, zero external network calls (see CONVENTIONS.md #1–#2) — a CDN
 * script would break offline/local-file use and republishing as a claude.ai artifact (strict CSP
 * blocks external hosts). Zero deps, zero build step.
 *
 * Follows the dataviz skill: one hue (sequential blue) for the reading line, status-palette reds/
 * ambers for alert markers (never a categorical hue), a safe-band fill, crosshair + tooltip,
 * always-visible legend for the 2 encoded roles (reading vs. safe band).
 *
 * API:
 *   const chart = createTimeseriesChart(containerEl, { unit: '°C' });
 *   chart.render({ readings, safeMin, safeMax, alerts, nowIndex });
 */

const NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

export function createTimeseriesChart(container, opts = {}) {
  const unit = opts.unit || '°C';
  // left must fit the longest axis label ("-24.4°C") — at 44 the minus sign clipped off the viewBox
  const PAD = { top: 16, right: 16, bottom: 28, left: 60 };
  let width = container.clientWidth || 800;
  let height = opts.height || 280;

  container.innerHTML = '';
  container.classList.add('ts-chart-root');

  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    width: '100%', height,
    role: 'img',
    'aria-label': 'Sensor temperature timeline with safe band and alert markers',
  });
  container.appendChild(svg);

  const tooltip = document.createElement('div');
  tooltip.className = 'ts-tooltip';
  tooltip.hidden = true;
  container.appendChild(tooltip);

  function scaleX(i, n) {
    const usable = width - PAD.left - PAD.right;
    return PAD.left + (n <= 1 ? 0 : (i / (n - 1)) * usable);
  }
  function scaleY(v, lo, hi) {
    const usable = height - PAD.top - PAD.bottom;
    const clamped = Math.max(lo, Math.min(hi, v));
    return PAD.top + usable - ((clamped - lo) / (hi - lo)) * usable;
  }

  function render(data) {
    const { readings, safeMin, safeMax, alerts = [], nowIndex } = data;
    svg.innerHTML = '';
    if (!readings || readings.length === 0) return;

    const n = nowIndex != null ? Math.min(nowIndex + 1, readings.length) : readings.length;
    const visible = readings.slice(0, n);
    const temps = visible.map((r) => r.tempC);
    const dataMin = Math.min(...temps, safeMin);
    const dataMax = Math.max(...temps, safeMax);
    const pad = Math.max(0.5, (dataMax - dataMin) * 0.15);
    const lo = dataMin - pad, hi = dataMax + pad;

    // Gridlines (recessive, hairline)
    const gridGroup = svgEl('g', { class: 'ts-grid' });
    const ticks = 4;
    for (let t = 0; t <= ticks; t++) {
      const v = lo + ((hi - lo) * t) / ticks;
      const y = scaleY(v, lo, hi);
      gridGroup.appendChild(svgEl('line', { x1: PAD.left, x2: width - PAD.right, y1: y, y2: y, class: 'ts-gridline' }));
      const label = svgEl('text', { x: PAD.left - 8, y: y + 4, class: 'ts-axis-label', 'text-anchor': 'end' });
      label.textContent = `${v.toFixed(1)}${unit}`;
      gridGroup.appendChild(label);
    }
    svg.appendChild(gridGroup);

    // Safe band fill
    const bandTop = scaleY(safeMax, lo, hi);
    const bandBottom = scaleY(safeMin, lo, hi);
    svg.appendChild(svgEl('rect', {
      x: PAD.left, y: bandTop, width: width - PAD.left - PAD.right, height: Math.max(0, bandBottom - bandTop),
      class: 'ts-safe-band',
    }));
    const bandLabel = svgEl('text', { x: width - PAD.right - 4, y: bandTop + 14, class: 'ts-band-label', 'text-anchor': 'end' });
    bandLabel.textContent = `safe band ${safeMin}–${safeMax}${unit}`;
    svg.appendChild(bandLabel);

    // Reading line (sequential blue — one series, no legend box needed per dataviz rules, but
    // we still show a compact legend because the safe band is a second encoded role)
    const points = visible.map((r, i) => `${scaleX(i, n)},${scaleY(r.tempC, lo, hi)}`).join(' ');
    svg.appendChild(svgEl('polyline', { points, class: 'ts-line', fill: 'none' }));

    // Alert markers
    const alertGroup = svgEl('g', { class: 'ts-alerts' });
    for (const a of alerts) {
      const idx = visible.findIndex((r) => r.ts === a.ts);
      if (idx === -1) continue;
      const cx = scaleX(idx, n);
      const cy = scaleY(visible[idx].tempC, lo, hi);
      const marker = svgEl('circle', {
        cx, cy, r: 6,
        class: a.level === 'critical' ? 'ts-marker-critical' : 'ts-marker-warning',
      });
      marker.appendChild(svgEl('title')).textContent = `${a.level.toUpperCase()} · ${a.message}`;
      alertGroup.appendChild(marker);
    }
    svg.appendChild(alertGroup);

    // Hover crosshair + tooltip (hit target spans the full chart width, snaps to nearest sample)
    const hit = svgEl('rect', {
      x: PAD.left, y: PAD.top, width: Math.max(1, width - PAD.left - PAD.right), height: Math.max(1, height - PAD.top - PAD.bottom),
      fill: 'transparent',
    });
    const crosshair = svgEl('line', { class: 'ts-crosshair', y1: PAD.top, y2: height - PAD.bottom });
    crosshair.style.display = 'none';
    svg.appendChild(crosshair);
    svg.appendChild(hit);

    hit.addEventListener('pointermove', (ev) => {
      const rect = svg.getBoundingClientRect();
      const scale = width / rect.width;
      const px = (ev.clientX - rect.left) * scale;
      const usable = width - PAD.left - PAD.right;
      const frac = Math.max(0, Math.min(1, (px - PAD.left) / usable));
      const idx = Math.round(frac * (n - 1));
      const r = visible[idx];
      if (!r) return;
      crosshair.style.display = '';
      crosshair.setAttribute('x1', scaleX(idx, n));
      crosshair.setAttribute('x2', scaleX(idx, n));
      const alert = alerts.find((a) => a.ts === r.ts);
      tooltip.hidden = false;
      tooltip.innerHTML = '';
      const time = document.createElement('div');
      time.className = 'ts-tooltip-time';
      time.textContent = new Date(r.ts).toLocaleTimeString();
      const val = document.createElement('div');
      val.className = 'ts-tooltip-value';
      val.textContent = `${r.tempC.toFixed(1)}${unit}`;
      tooltip.append(time, val);
      if (alert) {
        const al = document.createElement('div');
        al.className = `ts-tooltip-alert ts-tooltip-alert--${alert.level}`;
        al.textContent = `${alert.level === 'critical' ? '⛔' : '⚠'} ${alert.message}`;
        tooltip.appendChild(al);
      }
      const leftPct = (scaleX(idx, n) / width) * 100;
      tooltip.style.left = `${leftPct}%`;
      tooltip.style.top = '4px';
    });
    hit.addEventListener('pointerleave', () => {
      crosshair.style.display = 'none';
      tooltip.hidden = true;
    });
  }

  function resize() {
    width = container.clientWidth || width;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  }
  window.addEventListener('resize', resize);

  return { render, resize };
}
