const width = 780;
export function number(value, digits = 2) {
  return Number.isFinite(value) ? new Intl.NumberFormat('en', {
    maximumFractionDigits: digits, minimumFractionDigits: digits
  }).format(Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value) : '—';
}

const svgNumber = value => Math.round(value * 100) / 100;
const fmt = (value, digits) => number(value, digits);
const safe = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

function line(x1, y1, x2, y2, type = 'dimension') {
  return `<line class="${type}" x1="${svgNumber(x1)}" y1="${svgNumber(y1)}" x2="${svgNumber(x2)}" y2="${svgNumber(y2)}"/>`;
}

function text(x, y, label, type = 'diagram-label', anchor = 'middle') {
  return `<text class="${type}" x="${svgNumber(x)}" y="${svgNumber(y)}" text-anchor="${anchor}">${safe(label)}</text>`;
}

function box(x, y, w, h, type) {
  return `<rect class="${type}" x="${svgNumber(x)}" y="${svgNumber(y)}" width="${svgNumber(Math.max(0, w))}" height="${svgNumber(Math.max(0, h))}"/>`;
}

function circle(x, y, r, type = 'bar-dot') {
  return `<circle class="${type}" cx="${svgNumber(x)}" cy="${svgNumber(y)}" r="${svgNumber(r)}"/>`;
}

function path(points, type, close = false) {
  return `<path class="${type}" d="${points.map(([x, y], index) => `${index ? 'L' : 'M'}${svgNumber(x)},${svgNumber(y)}`).join(' ')}${close ? ' Z' : ''}"/>`;
}

function frame(title, body, height, grid = true) {
  const gridLines = grid ? Array.from({ length: Math.ceil(height / 20) }, (_, i) => line(0, i * 20, width, i * 20, 'grid-line')).join('')
    + Array.from({ length: Math.ceil(width / 20) }, (_, i) => line(i * 20, 0, i * 20, height, 'grid-line')).join('') : '';
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${safe(title)}"><title>${safe(title)}</title>${gridLines}${body}</svg>`;
}

function horizontal(a, b, y, edge, label) {
  return line(a, edge, a, y + 4) + line(b, edge, b, y + 4) + line(a, y, b, y)
    + line(a - 3, y + 3, a + 3, y - 3) + line(b - 3, y + 3, b + 3, y - 3)
    + text((a + b) / 2, y - 5, label);
}

function vertical(a, b, x, edge, label, side = 'right') {
  const labelX = side === 'right' ? x + 6 : x - 6;
  return line(edge, a, x + 3, a) + line(edge, b, x + 3, b) + line(x, a, x, b)
    + line(x - 3, a + 3, x + 3, a - 3) + line(x - 3, b + 3, x + 3, b - 3)
    + text(labelX, (a + b) / 2 + 4, label, 'diagram-label', side === 'right' ? 'start' : 'end');
}

function arrow(x, y1, y2, type = 'detail-line') {
  const sign = Math.sign(y2 - y1);
  return line(x, y1, x, y2, type) + path([[x - 4, y2 - sign * 6], [x, y2], [x + 4, y2 - sign * 6]], type);
}

function geometryScale(geometry, padTop = 72, availableHeight = 163, maxWidth = 582) {
  const { pads } = geometry;
  const left = pads[0].x0;
  const right = pads[1].x1;
  const scale = Math.min(maxWidth / (right - left), availableHeight / Math.max(...pads.map(p => p.B)));
  return {
    x: value => width / 2 + (value - (right + left) / 2) * scale,
    y: value => padTop + availableHeight / 2 - value * scale,
    scale
  };
}

export function planDrawing(geometry) {
  const { pads, beam, columnSpan } = geometry;
  const { x, y, scale } = geometryScale(geometry);
  let content = text(15, 19, 'FOUNDATION PLAN', 'diagram-title', 'start');
  content += line(x(pads[0].x0), y(0), x(pads[1].x1), y(0), 'centerline');
  content += box(x(beam.x0), y(beam.b / 2), beam.L * scale, beam.b * scale, 'strap');
  content += line(x(beam.x0), y(0), x(beam.x1), y(0), 'centerline');
  for (const [index, pad] of pads.entries()) {
    const left = x(pad.x0);
    const right = x(pad.x1);
    const column = x(pad.columnX);
    const colLeft = x(pad.columnX - pad.cx / 2);
    const colRight = x(pad.columnX + pad.cx / 2);
    content += box(left, y(pad.B / 2), pad.L * scale, pad.B * scale, 'pad');
    content += line(left, y(0), right, y(0), 'centerline');
    content += line(column, 47, column, y(-pad.B / 2), 'centerline');
    content += box(colLeft, y(pad.cy / 2), pad.cx * scale, pad.cy * scale, 'column');
    content += text((left + right) / 2, y(pad.B / 2) - 10, index === 0 ? 'EXTERNAL FOOTING' : 'INTERNAL FOOTING', 'diagram-title');
    content += horizontal(left, right, 271, y(-pad.B / 2), `L${index + 1} = ${fmt(pad.L)} m`);
    const dimensionOnRight = index === 1;
    const dimensionX = dimensionOnRight ? right + 16 : left - 16;
    content += vertical(y(pad.B / 2), y(-pad.B / 2), dimensionX, dimensionOnRight ? right : left,
      `B${index + 1} ${fmt(pad.B)} m`, dimensionOnRight ? 'right' : 'left');
    const labelY = y(-pad.cy / 2) + 17;
    content += line(colRight, y(-pad.cy / 2), colRight + 7, labelY - 4);
    content += text(colRight + 9, labelY, `${fmt(pad.cx * 1000, 0)} × ${fmt(pad.cy * 1000, 0)} mm`, 'diagram-label', 'start');
  }
  content += horizontal(x(pads[0].columnX), x(pads[1].columnX), 47, 63, `${fmt(columnSpan)} m COLUMN C/C`);
  const beamMiddle = (x(beam.x0) + x(beam.x1)) / 2;
  content += text(beamMiddle, y(beam.b / 2) - 9, 'STRAP BEAM', 'diagram-title');
  content += line(beamMiddle, y(-beam.b / 2), beamMiddle, y(-beam.b / 2) + 15);
  content += text(beamMiddle, y(-beam.b / 2) + 28, `b = ${fmt(beam.b * 1000, 0)} mm`, 'diagram-label');
  const boundaryX = x(pads[0].x0);
  content += line(boundaryX, 59, boundaryX, y(pads[0].B / 2) - 21, 'boundary');
  return frame('Scaled plan of the external footing, internal footing, columns and strap beam', content, 282);
}

export function sectionDrawing(analysis, beamDesign, footings, activeCase) {
  const { geometry } = analysis;
  const { pads, beam } = geometry;
  const { x, scale } = geometryScale(geometry, 70, 220, 470);
  const depth = Math.max(...pads.map(p => -p.base));
  const verticalScale = Math.min(142 / Math.max(depth, 0.3), scale * 1.45);
  const y = z => 59 - z * verticalScale;
  let content = text(15, 19, 'LONGITUDINAL SECTION', 'diagram-title', 'start');
  content += line(37, y(0), 743, y(0), 'boundary') + text(42, y(0) - 6, 'GROUND DATUM', 'diagram-label', 'start');
  content += box(x(beam.x0), y(beam.top), beam.L * scale, beam.h * verticalScale, 'strap');
  for (const [index, pad] of pads.entries()) {
    const left = x(pad.x0);
    const right = x(pad.x1);
    const column = x(pad.columnX);
    content += box(left, y(pad.top), pad.L * scale, pad.h * verticalScale, 'pad');
    content += box(x(pad.columnX - pad.cx / 2), y(0), pad.cx * scale, y(pad.top) - y(0), 'column');
    content += vertical(y(pad.top), y(pad.base), index ? right + 14 : left - 14, index ? right : left,
      `${fmt(pad.h * 1000, 0)} mm`, index ? 'right' : 'left');
    const depthLabel = `D${index + 1} = ${fmt(pad.Df)} m`;
    content += vertical(y(0), y(pad.base), index ? right + 62 : left - 62, index ? right + 39 : left - 39,
      depthLabel, index ? 'right' : 'left');
    const reaction = activeCase?.pads?.[index];
    const columnLoad = activeCase?.loads?.columns?.[index]?.total;
    if (reaction && Number.isFinite(columnLoad)) {
      content += arrow(column, 35, 55, 'dimension');
      content += text(column, 32, `P = ${fmt(columnLoad, 1)} kN`, 'diagram-value');
      if (reaction.soil && reaction.reaction > 0) {
        const { x0, x1, q0, q1 } = reaction.soil;
        const pressureScale = 34 / Math.max(1, ...activeCase.pads.map(p => p.qMax));
        const baseline = y(pad.base) + 4;
        content += path([[x(x0), baseline], [x(x0), baseline + q0 * pressureScale],
          [x(x1), baseline + q1 * pressureScale], [x(x1), baseline]], 'pressure', true);
        content += arrow(x(reaction.resultantX), baseline + 41, baseline + 5);
        content += text((left + right) / 2, baseline + 55, `R = ${fmt(reaction.reaction, 1)} kN`, 'diagram-value');
      }
    }
    const design = index ? footings?.internal : footings?.external;
    if (design) {
      const { footCover, footBar } = analysis.input;
      for (const face of ['bottom', 'top']) {
        const sign = face === 'bottom' ? 1 : -1;
        const faceElevation = face === 'bottom' ? pad.base : pad.top;
        const outerBarZ = faceElevation + sign * (footCover + .5 * footBar) / 1000;
        const innerBarZ = faceElevation + sign * (footCover + 1.5 * footBar) / 1000;
        const inset = footCover / 1000 * scale;
        if (design.x?.[face]?.providedAs > 0) {
          content += line(left + inset, y(outerBarZ), right - inset, y(outerBarZ), 'bar-line');
        }
        const mat = design.y?.[face];
        if (mat?.providedAs > 0 && mat.count <= 80) {
          const centreInset = inset + footBar / 2000 * scale;
          const positions = Array.from({ length: mat.count }, (_, i) => left + centreInset
            + (right - left - 2 * centreInset) * (mat.count === 1 ? .5 : i / (mat.count - 1)));
          content += positions.map(position => circle(position, y(innerBarZ), Math.max(.85, footBar * scale / 2000))).join('');
        }
      }
    }
  }
  const beamCenter = (x(beam.x0) + x(beam.x1)) / 2;
  const beamLabelY = Math.min(y(beam.base) + 22, 253);
  content += text(beamCenter, beamLabelY, `STRAP ${fmt(beam.b * 1000, 0)} × ${fmt(beam.h * 1000, 0)} mm`, 'diagram-title');
  content += text(beamCenter, beamLabelY + 15, `CLEAR GAP ${fmt(beam.L)} m`, 'diagram-label');
  if (beamDesign?.top && beamDesign?.bottom) {
    const { top, bottom, shear, anchorage } = beamDesign;
    const xStart = beam.x0 - Math.min(anchorage?.requiredLength / 1000 || 0, (anchorage?.leftAvailable ?? 0) / 1000);
    const xEnd = beam.x1 + Math.min(anchorage?.requiredLength / 1000 || 0, (anchorage?.rightAvailable ?? 0) / 1000);
    if (Number.isFinite(top.d) && Number.isFinite(bottom.d)) {
      if (top.providedArea > 0) content += line(x(xStart), y(beam.base + top.d / 1000), x(xEnd), y(beam.base + top.d / 1000), 'bar-line');
      if (bottom.providedArea > 0) content += line(x(xStart), y(beam.top - bottom.d / 1000), x(xEnd), y(beam.top - bottom.d / 1000), 'bar-line');
      const spacing = shear?.spacing / 1000;
      if (spacing > 0) {
        const step = spacing * Math.max(1, Math.ceil(beam.L / spacing / 95));
        for (let position = beam.x0 + Math.min(.05, spacing / 2); position < beam.x1; position += step) {
          content += line(x(position), y(beam.base + top.d / 1000), x(position), y(beam.top - bottom.d / 1000), 'detail-line');
        }
      }
    }
    content += text(beamCenter, 287, `${top.text}  /  ${bottom.text}  /  ${shear?.text ?? '—'}`, 'diagram-value');
    if (anchorage?.requiredLength > 0) {
      content += text(beamCenter, 306, `Straight development required ${fmt(anchorage.requiredLength, 0)} mm at each pad face`);
    }
  }
  return frame('Longitudinal section with applied loads, pad soil reactions, strap bars and links', content, 317);
}

export function actionDrawing(beam, mode = 'moment') {
  const isMoment = mode === 'moment';
  const title = isMoment ? 'BENDING MOMENT' : 'SHEAR FORCE';
  const unit = isMoment ? 'kN·m' : 'kN';
  const start = 100;
  const end = 704;
  const x = value => start + (value - beam.x0) / beam.L * (end - start);
  const values = Array.from({ length: 121 }, (_, index) => {
    const s = beam.L * index / 120;
    const value = isMoment ? beam.left.M + beam.left.V * s - beam.w * s * s / 2 : beam.left.V - beam.w * s;
    return { x: beam.x0 + s, value };
  });
  if (isMoment) {
    for (const peak of [beam.positive, beam.negative]) {
      if (peak && Number.isFinite(peak.x)) values.push({ x: peak.x, value: peak.M });
    }
    values.sort((a, b) => a.x - b.x);
  }
  const maximum = Math.max(1, ...values.map(point => Math.abs(point.value)));
  const y = value => 145 - value * 91 / maximum;
  let content = text(15, 19, `${title} · ${unit}`, 'diagram-title', 'start');
  for (const factor of [-1, -.5, 0, .5, 1]) {
    content += line(start, y(factor * maximum), end, y(factor * maximum), factor === 0 ? 'zero-line' : 'grid-line');
    content += text(start - 10, y(factor * maximum) + 4, fmt(factor * maximum, 1), 'diagram-label', 'end');
  }
  for (const sign of [1, -1]) {
    const points = [[start, y(0)], ...values.map(point => [x(point.x), y(sign * Math.max(sign * point.value, 0))]), [end, y(0)]];
    content += path(points, isMoment ? (sign > 0 ? 'positive' : 'negative') : 'shear-plot', true);
  }
  content += line(start, 47, start, 248, 'centerline') + line(end, 47, end, 248, 'centerline');
  content += text(start, 263, 'EXTERNAL PAD FACE', 'diagram-title') + text(end, 263, 'INTERNAL PAD FACE', 'diagram-title');
  content += horizontal(start, end, 291, 275, `LOCAL x · ${fmt(beam.L)} m CLEAR GAP`);
  const peaks = isMoment
    ? [beam.positive, beam.negative].filter(peak => Math.abs(peak?.M) > 1e-8).map(peak => ({ x: peak.x, value: peak.M }))
    : [beam.left, beam.right].map(peak => ({ x: peak.x, value: peak.V }));
  for (const peak of peaks) {
    const px = x(peak.x);
    const pxAnchor = px < start + 90 ? 'start' : px > end - 90 ? 'end' : 'middle';
    const labelX = pxAnchor === 'start' ? px + 8 : pxAnchor === 'end' ? px - 8 : px;
    content += circle(px, y(peak.value), 3);
    content += text(labelX, y(peak.value) + (peak.value < 0 ? 14 : -9), `${fmt(peak.value, 1)} ${unit}`, 'diagram-value', pxAnchor);
  }
  return frame(`${isMoment ? 'Bending moment' : 'Shear force'} diagram along the beam clear gap`, content, 302);
}

export function crossSectionDrawing(inputs, design) {
  const { b, h, cover, link } = inputs;
  const scale = Math.min(310 / b, 211 / h);
  const left = 312 - b * scale / 2;
  const right = left + b * scale;
  const top = 38;
  const bottom = top + h * scale;
  const inset = (cover + link / 2) * scale;
  let content = text(15, 19, 'STRAP CROSS-SECTION', 'diagram-title', 'start');
  content += box(left, top, b * scale, h * scale, 'strap');
  if (2 * inset < Math.min(b, h) * scale) {
    content += box(left + inset, top + inset, b * scale - 2 * inset, h * scale - 2 * inset, 'detail-line');
  }
  const rows = [{ position: 'top', y: top + (h - (design?.top?.d ?? 0)) * scale },
    { position: 'bottom', y: bottom - (h - (design?.bottom?.d ?? 0)) * scale }];
  for (const row of rows) {
    const result = design?.[row.position];
    if (!result) continue;
    const barInset = (cover + link + result.diameter / 2) * scale;
    if (result.providedArea > 0 && result.count > 0 && result.count <= 50 && 2 * barInset < b * scale && row.y > top && row.y < bottom) {
      for (let i = 0; i < result.count; i++) {
        const ratio = result.count === 1 ? .5 : i / (result.count - 1);
        content += circle(left + barInset + (b * scale - 2 * barInset) * ratio, row.y, result.diameter * scale / 2);
      }
    }
    const labelY = row.position === 'top' ? 63 : 124;
    content += line(right, row.y, 512, labelY - 4);
    content += text(524, labelY, result.text, 'diagram-value', 'start');
  }
  content += text(524, 176, design?.shear?.text ?? 'Links unavailable', 'diagram-value', 'start');
  content += text(524, 204, `Nominal cover to links ${fmt(cover, 0)} mm`, 'diagram-label', 'start');
  if (inset > 0) {
    const coverToLink = left + cover * scale;
    content += line(left, top + 16, coverToLink, top + 16)
      + line(left, top + 12, left, top + 20) + line(coverToLink, top + 12, coverToLink, top + 20);
  }
  content += horizontal(left, right, bottom + 29, bottom, `${fmt(b, 0)} mm`);
  content += vertical(top, bottom, left - 19, left, `${fmt(h, 0)} mm`, 'left');
  return frame('Strap beam cross-section with reinforcement quantities and nominal cover', content, 289);
}
