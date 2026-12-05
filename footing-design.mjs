import { pressureIntegral } from './analysis.mjs';
import {
  bondDesign,
  concreteShear,
  designRectangularFlexure,
  minimumFlexureRatio,
} from './beam-design.mjs';

const MM = 1000;
const EPS = 1e-8;
const fmt = (value, digits = 1) => Number.isFinite(value) ? value.toFixed(digits) : '—';
const check = (label, passes, detail) => ({ label, status: passes ? 'PASS' : 'FAIL', detail });
const warn = (label, detail) => ({ label, status: 'WARNING', detail });
const na = (label, detail) => ({ label, status: 'N/A', detail });
const trace = (parameter, formula, value, unit, reference) => ({ parameter, formula, value, unit, reference });
const maxBy = (points, score) => points.reduce((best, p) => score(p) > score(best) ? p : best);
const within = (x, min, max) => x >= min - EPS && x <= max + EPS;
const sorted = (values) => Array.from(new Set(values)).sort((a, b) => a - b);

const refs = {
  pressure: 'BS 8110-1 §3.11.2.1',
  moment: 'BS 8110-1 §§3.11.2.2, 3.11.3.1',
  distribution: 'BS 8110-1 §3.11.3.2',
  oneWay: 'BS 8110-1 §§3.11.3.3–4, 3.5.5 and Tables 3.8/3.16',
  punching: 'BS 8110-1 §§3.11.3.4(b), 3.7.6, 3.7.7',
  bond: 'BS 8110-1 §3.12.8 and Table 3.26',
  spacing: 'BS 8110-1 §§3.12.11.1, 3.12.11.2.1, 3.12.11.2.7',
  steel: 'BS 8110-1 §3.12.5.3 and Table 3.25',
};

function grossPressure(soil, x) {
  if (soil.x1 <= soil.x0 || !within(x, soil.x0, soil.x1)) return 0;
  return soil.q0 + (soil.q1 - soil.q0) * (x - soil.x0) / (soil.x1 - soil.x0);
}

function netIntegral(state, pad, left, right) {
  if (right <= left + EPS) return { force: 0, moment: 0 };
  const gross = pressureIntegral(state.soil, pad, left, right);
  const dead = (right - left) * pad.B * state.distributedPressure;
  return { force: gross.force - dead, moment: gross.moment - dead * (left + right) / 2 };
}

function strapAction(beam, index) {
  return index === 0 ? { x: beam.left.x, force: -beam.left.V, moment: beam.left.M }
    : { x: beam.right.x, force: beam.right.V, moment: -beam.right.M };
}

function longitudinalCuts(pad, state, strap, caseId) {
  const leftFace = pad.columnX - pad.cx / 2;
  const rightFace = pad.columnX + pad.cx / 2;
  return [
    { left: pad.x0, right: leftFace, face: leftFace, side: -1, name: 'left X face' },
    { left: rightFace, right: pad.x1, face: rightFace, side: 1, name: 'right X face' },
  ].filter(({ left, right }) => right - left > EPS).map((cut) => {
    const hasStrap = within(strap.x, cut.left, cut.right);
    const at = (x) => {
      const outside = cut.side < 0 ? netIntegral(state, pad, pad.x0, x)
        : netIntegral(state, pad, x, pad.x1);
      const force = outside.force + (hasStrap ? strap.force : 0);
      const moment = outside.moment - x * outside.force
        + (hasStrap ? strap.moment + (strap.x - x) * strap.force : 0);
      return {
        x, force, moment: cut.side * moment, caseId, side: cut.side, face: cut.face,
        label: `${cut.name}, x = ${fmt(x, 3)} m`,
      };
    };
    const { soil, distributedPressure } = state;
    const qRise = soil.q1 - soil.q0;
    const zeroPressure = Math.abs(qRise) > EPS
      ? soil.x0 + (soil.x1 - soil.x0) * (distributedPressure - soil.q0) / qRise
      : null;
    const knots = sorted([
      cut.left, cut.right,
      ...[soil.x0, soil.x1].filter((x) => x > cut.left && x < cut.right),
      ...(zeroPressure !== null && within(zeroPressure, soil.x0, soil.x1)
        && zeroPressure > cut.left && zeroPressure < cut.right ? [zeroPressure] : []),
    ]);
    // Outside force is monotone between these breakpoints. A root is an exact flexural extremum.
    const roots = [];
    for (let i = 1; i < knots.length; i++) {
      let left = knots[i - 1];
      let right = knots[i];
      const sign = Math.sign(at(left).force);
      if (sign * at(right).force >= 0) continue;
      for (let n = 0; n < 48; n++) {
        const mid = (left + right) / 2;
        const force = at(mid).force;
        if (Math.abs(force) < EPS) {
          left = right = mid;
          break;
        }
        if (Math.sign(force) === sign) left = mid;
        else right = mid;
      }
      roots.push((left + right) / 2);
    }
    return { ...cut, at, knots, roots, toward: cut.side < 0 ? pad.x1 : pad.x0 };
  });
}

function transverseCuts(pad, state, caseId) {
  const projection = (pad.B - pad.cy) / 2;
  if (projection <= EPS) return [];
  const xs = sorted([pad.x0, pad.x1, state.soil.x0, state.soil.x1])
    .filter((x) => within(x, pad.x0, pad.x1));
  const pressures = xs.map((x) => ({ x, q: grossPressure(state.soil, x) - state.distributedPressure }));
  if (state.soil.x0 > pad.x0 + EPS || state.soil.x1 < pad.x1 - EPS) {
    pressures.push({ x: state.soil.x0 > pad.x0 + EPS ? pad.x0 : pad.x1, q: -state.distributedPressure });
  }
  const extremes = [...new Set([maxBy(pressures, ({ q }) => q), maxBy(pressures, ({ q }) => -q)])];
  return extremes.map(({ x, q }) => ({
    at: (y) => {
      const arm = Math.max(0, pad.B / 2 - y);
      return { x: y, force: q * pad.L * arm, moment: q * pad.L * arm ** 2 / 2,
        caseId, side: 1, face: pad.cy / 2, pressure: q, pressureX: x,
        label: `either Y wing, |y| = ${fmt(y, 3)} m (peak at x = ${fmt(x, 3)} m)` };
    },
    left: pad.cy / 2, right: pad.B / 2, face: pad.cy / 2, side: 1,
    knots: [pad.cy / 2, pad.B / 2], roots: [], toward: -pad.B / 2,
  }));
}

function spacingLimit(requiredArea, width, depth, steel, h, cover) {
  const absolute = Math.min(3 * depth, 750);
  // With greater cover, retain a conservative grid limit but defer crack width to a separate check.
  if (cover > 50) return Math.min(absolute, 150);
  const steelPct = 100 * requiredArea / (width * depth);
  if (steelPct < 0.3 || (steel === 250 && h <= 250) || (steel === 500 && h <= 200)) return absolute;
  const table328 = Math.min(70000 / steel, 300);
  return Math.min(absolute, table328 / Math.min(1, steelPct));
}

function zoneSummary(count, origin, spacing, distribution, barArea, requiredArea) {
  const { center, halfZone, min, max, threshold } = distribution;
  return [[min, center, -1], [center, max, 1]].map(([lo, hi, side]) => {
    const reach = hi - lo;
    if (reach <= threshold + EPS || requiredArea <= EPS) {
      return { side, requiredArea: 0, providedArea: 0, pass: true };
    }
    const zoneLeft = Math.max(lo, center - halfZone);
    const zoneRight = Math.min(hi, center + halfZone);
    const first = Math.max(0, Math.ceil((zoneLeft - origin - EPS) / spacing));
    const last = Math.min(count - 1, Math.floor((zoneRight - origin + EPS) / spacing));
    let num = Math.max(0, last - first + 1);
    const centerBar = Math.round((center - origin) / spacing);
    // A bar on the column centerline is shared by the two halves.
    if (centerBar >= first && centerBar <= last
      && Math.abs(origin + centerBar * spacing - center) < EPS) num -= 0.5;
    const target = (2 / 3) * requiredArea * reach / (max - min);
    return { side, requiredArea: target, providedArea: num * barArea, pass: num * barArea + EPS >= target };
  });
}

function designMat(inputs, dimensions, demand, face, depth, distribution) {
  const { fcu, fy, footBar: diameter, footCover: cover } = inputs;
  const { width, h } = dimensions;
  const moment = Math.max(0, demand.moment * (face === 'bottom' ? 1 : -1));
  const minimumRatio = minimumFlexureRatio(fy);
  const aggregate = inputs.aggregate ?? 20;
  if (face === 'top' && moment <= EPS) {
    return { requiredAs: 0, minimumAs: 0, providedAs: 0, spacing: null, count: 0, diameter,
      depth, moment, demand, active: false, status: 'N/A', text: 'No top mat from strip flexure', checks: [], trace: [] };
  }
  const args = { moment, b: width, h, d: depth, fcu, fy, minimumRatio };
  const initial = designRectangularFlexure(args);
  const requiredAs = initial.requiredArea;
  const minimumAs = initial.minimumArea;
  const requiredForLayout = Math.max(minimumAs, Number.isFinite(requiredAs) ? requiredAs : 0);
  const barArea = Math.PI * diameter ** 2 / 4;
  const minClear = Math.max(aggregate + 5, diameter);
  const maxClear = spacingLimit(requiredForLayout, width, depth, fy, h, cover);
  const origin = distribution.min + cover + diameter / 2;
  const usable = width - 2 * cover - diameter;
  const minCount = Math.max(2, Math.ceil(requiredForLayout / barArea - EPS),
    Math.ceil(usable / (maxClear + diameter) - EPS) + 1);
  const maxCount = Math.min(2000, Math.floor(usable / (minClear + diameter) + EPS) + 1);
  let count = Math.min(Math.max(0, maxCount), minCount);
  let spacing = count > 1 ? usable / (count - 1) : null;
  let zones = spacing > 0 ? zoneSummary(count, origin, spacing, distribution, barArea, requiredAs) : [];
  while (count >= 2 && count < maxCount && zones.some((zone) => !zone.pass)) {
    count++;
    spacing = usable / (count - 1);
    zones = zoneSummary(count, origin, spacing, distribution, barArea, requiredAs);
  }
  const providedAs = count * barArea;
  const flexure = designRectangularFlexure({ ...args, providedArea: providedAs });
  const clear = spacing === null ? null : spacing - diameter;
  const layerFit = count >= 2 && clear + EPS >= minClear && clear <= maxClear + EPS;
  const zonePass = zones.every((zone) => zone.pass);
  const passes = flexure.pass && layerFit && zonePass;
  const text = count >= 2
    ? `${count}Ø${diameter} at ${fmt(spacing)} mm c/c · ${face}`
    : 'No feasible single layer';
  return {
    active: true, moment, demand, requiredAs, minimumAs, providedAs, spacing, minClear, maxClear,
    zones, count, diameter, depth, status: passes ? 'PASS' : 'FAIL', text, layerFit, zonePass, flexure,
    checks: [
      check(`${face} flexure`, flexure.pass,
        `${fmt(moment, 2)} kN·m · ${demand.caseId} · ${demand.label}. Provide ${fmt(providedAs, 0)} mm²; demand ${fmt(requiredAs, 0)} mm² and minimum ${fmt(minimumAs, 0)} mm².`),
      check(`${face} minimum reinforcement`, providedAs + EPS >= minimumAs,
        `${fmt(providedAs, 0)} mm² provided / ${fmt(minimumAs, 0)} mm² minimum.`),
      check(`${face} bar spacing`, layerFit,
        `${fmt(clear)} mm clear; limits ${fmt(minClear, 0)} to ${fmt(maxClear, 0)} mm.`),
      check(`${face} steel distribution`, zonePass,
        zones.some((zone) => zone.requiredArea > 0)
          ? 'Uniform grid checked for the required steel area within the column-adjacent zones.'
          : 'Column-adjacent concentration is not triggered by the strip geometry.'),
    ],
    trace: [
      trace(`${face} design moment`, 'Envelope of signed section moments with all ULS loads on one side', moment, 'kN·m', refs.moment),
      trace(`${face} effective depth`, 'h − cover − ϕ/2 − crossing layer (Y only)', depth, 'mm', 'Bar geometry'),
      trace(`${face} K`, 'M × 10⁶ / (b d² fcu)', flexure.K, '—', 'BS 8110-1 §3.4.4.4'),
      trace(`${face} lever arm`, 'z = min[0.95d, d(0.5 + √(0.25 − K/0.9))]', flexure.leverArm, 'mm', 'BS 8110-1 §3.4.4.4'),
      trace(`${face} required reinforcement`, '(M × 10⁶) / (0.87fy z)', requiredAs, 'mm²', 'BS 8110-1 §3.4.4.4'),
      trace(`${face} minimum reinforcement`, 'As,min = minimum tension ratio × b h', minimumAs, 'mm²', refs.steel),
      trace(`${face} provided reinforcement`, 'n × πϕ² / 4', providedAs, 'mm²', refs.distribution),
      trace(`${face} clear bar spacing`, '(b − 2 cover − ϕ) / (n − 1) − ϕ', clear, 'mm', refs.spacing),
      ...zones.filter(({ requiredArea: zoneArea }) => zoneArea > 0).map((zone) =>
        trace(`${face} zone ${zone.side < 0 ? '−' : '+'} steel`,
          `Number of bars inside the zone × bar area; ≥ ${fmt(zone.requiredArea, 0)} mm²`,
          zone.providedArea, 'mm²', refs.distribution)),
    ],
  };
}

function anchorage(inputs, geometry, mats, cuts, axis) {
  const isX = axis === 'X';
  const min = isX ? geometry.x0 : -geometry.B / 2;
  const max = isX ? geometry.x1 : geometry.B / 2;
  const physicalWidths = isX ? geometry.B : geometry.L;
  const { fcu, fy, footBar: diameter, footCover: cover } = inputs;
  const samples = mats.filter(({ active }) => active).flatMap((mat) => {
    return cuts.flatMap((cut) => {
      if (cut.right - cut.left <= EPS) return [];
      // The interface itself belongs to the strap cage. Check analytical cuts in the pad where
      // pad bars can develop into the opposing half, including each column face.
      const anchorCuts = sorted([cut.face, ...cut.roots])
        .map(cut.at).filter((p) => p.x > min + EPS && p.x < max - EPS);
      return anchorCuts.map((point) => {
        const moment = Math.max(0, point.moment * (mat === mats[0] ? 1 : -1));
        const localFlexure = designRectangularFlexure({
          moment, b: physicalWidths * MM, h: geometry.h * MM, d: mat.depth, fcu, fy,
        });
        const steelStress = localFlexure.leverArm > 0 && mat.providedAs > 0
          ? Math.min(0.87 * fy, moment * 1e6 / (localFlexure.leverArm * mat.providedAs)) : 0.87 * fy;
        const required = moment > EPS ? bondDesign({
          fy, fcu, diameter, steelStress, barType: inputs.barType ?? 'type2',
        }).requiredLength : 0;
        const available = Math.max(0, Math.min(point.x - min, max - point.x) * MM - cover);
        return { ...point, required, available, usage: required / (available || EPS) };
      });
    });
  });
  const critical = samples.length ? maxBy(samples, (p) => p.usage) : null;
  const passes = !critical || critical.usage <= 1 + EPS;
  return {
    critical, status: passes ? 'PASS' : 'FAIL',
    detail: critical && critical.required > EPS
      ? `${fmt(critical.required)} mm demand / ${fmt(critical.available)} mm straight length. ${critical.caseId} · ${critical.label}.`
      : 'No flexural bar force requires development at the tested pad critical sections.',
    trace: critical ? [
      trace('Required straight development at pad cut', 'lᵦ = ϕ σₛ / (4 β √fcu)', critical.required, 'mm', refs.bond),
      trace('Available straight development at pad cut', 'Distance from cut to the nearest bar end', critical.available, 'mm', 'Bar geometry'),
    ] : [],
  };
}

function designOneWay(inputs, cuts, mats, width, axis) {
  const { fcu, footCover: cover } = inputs;
  const { bottom, top } = mats;
  const maximum = Math.min(0.8 * Math.sqrt(fcu), 5);
  const sections = cuts.flatMap((cut) => {
    const nominalD = Math.min(bottom.depth, top.active ? top.depth : bottom.depth) / MM;
    const dSection = cut.face + cut.side * nominalD;
    const hasDCut = within(dSection, cut.left, cut.right);
    const sectionLocations = [
      { x: cut.face, faceCheck: true },
      ...cut.knots.filter((x) => !hasDCut || cut.side * (x - cut.face) >= nominalD)
        .map((x) => ({ x, faceCheck: false })),
      ...(hasDCut ? [{ x: dSection, faceCheck: false }] : []),
    ];
    return sectionLocations.map(({ x, faceCheck }) => {
      const section = cut.at(x);
      const mat = section.moment < -EPS ? top : bottom;
      const d = mat.depth;
      const development = Math.abs(x - cut.toward) * MM - cover;
      const area = development >= d && mat.active ? mat.providedAs : 0;
      const stress = Math.abs(section.force) * MM / (width * d);
      const vc = concreteShear({ fcu, b: width, d, area }).stress;
      const capacity = faceCheck ? maximum : Math.min(vc, maximum);
      return { ...section, faceCheck, force: Math.abs(section.force), stress, vc, capacity, depth: d,
        critical: faceCheck ? 'column face' : hasDCut ? 'at or beyond d from face' : 'short projection',
        usage: stress > EPS ? stress / (capacity || EPS) : 0 };
    });
  });
  if (!sections.length) return { status: 'N/A', face: null, critical: null, trace: [], detail: 'No clear projection in this axis.' };
  const critical = maxBy(sections, (p) => p.usage);
  const face = maxBy(sections.filter(({ faceCheck }) => faceCheck), (p) => p.usage);
  return {
    ...critical, critical: critical.label, face, status: critical.usage <= 1 + EPS ? 'PASS' : 'FAIL',
    detail: `${critical.caseId} · ${critical.label}. ${fmt(critical.stress, 3)} / ${fmt(critical.capacity, 3)} MPa. Plain footing, no shear links.`,
    trace: [
      trace(`${axis} critical one-way shear`, 'V = |Σ ULS vertical forces on outside of cut|', critical.force, 'kN', refs.oneWay),
      trace(`${axis} one-way shear stress`, 'v = V × 10³ / (b d)', critical.stress, 'N/mm²', refs.oneWay),
      trace(`${axis} governing shear limit`, critical.faceCheck ? 'min(0.8 √fcu, 5)' : 'min(vc from Table 3.8, 0.8 √fcu, 5)',
        critical.capacity, 'N/mm²', refs.oneWay),
      trace(`${axis} face shear stress`, 'vface = Vface × 10³ / (b d)', face.stress, 'N/mm²', refs.oneWay),
    ],
  };
}

function punchingPaths(pad, offset) {
  const xl = pad.columnX - pad.cx / 2 - offset;
  const xr = pad.columnX + pad.cx / 2 + offset;
  const yl = -pad.cy / 2 - offset;
  const yr = pad.cy / 2 + offset;
  const y0 = -pad.B / 2;
  const y1 = pad.B / 2;
  const base = {
    xl: Math.max(xl, pad.x0), xr: Math.min(xr, pad.x1),
    yl: Math.max(yl, y0), yr: Math.min(yr, y1),
    open: [xl <= pad.x0 + EPS, xr >= pad.x1 - EPS, yl <= y0 + EPS, yr >= y1 - EPS],
  };
  const paths = [base];
  [
    { key: 'xl', edge: pad.x0, index: 0, openLength: base.yr - base.yl },
    { key: 'xr', edge: pad.x1, index: 1, openLength: base.yr - base.yl },
    { key: 'yl', edge: y0, index: 2, openLength: base.xr - base.xl },
    { key: 'yr', edge: y1, index: 3, openLength: base.xr - base.xl },
  ].forEach(({ key, edge, index, openLength }) => {
    if (base.open[index] || 2 * Math.abs(base[key] - edge) > openLength + EPS) return;
    const open = base.open.map((isOpen, i) => isOpen || i === index);
    paths.push({ ...base, [key]: edge, open });
  });
  return paths.map((path) => {
    const x = path.xr - path.xl;
    const y = path.yr - path.yl;
    const [left, right, near, far] = path.open.map(Number);
    const perimeter = (2 - left - right) * y + (2 - near - far) * x;
    const openCount = left + right + near + far;
    return { ...path, perimeter, y, openCount, opposite: (left && right) || (near && far),
      label: openCount === 0 ? 'closed rectangle' : openCount === 1 ? 'three-sided edge' : 'clipped at multiple edges' };
  });
}

function punchingDesign(inputs, pad, cases, index, mats) {
  const { fcu } = inputs;
  const d = Math.min(mats.x.bottom.depth, mats.y.bottom.depth);
  const vMax = Math.min(0.8 * Math.sqrt(fcu), 5);
  const vc = (face) => Math.min(...[['x', pad.B], ['y', pad.L]].map(([axis, width]) => {
    const barSet = mats[axis][face];
    return barSet.active ? concreteShear({ fcu, b: width * MM, d: barSet.depth, area: barSet.providedAs }).stress : 0;
  }));
  const vcBottom = vc('bottom');
  const vcTop = vc('top');
  const sections = cases.flatMap((designCase) => {
    const state = designCase.pads[index];
    const strap = strapAction(designCase.beam, index);
    return [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5].flatMap((multiple) =>
      punchingPaths(pad, multiple * d / MM).map((path) => {
        const net = netIntegral(state, pad, path.xl, path.xr);
        const fraction = path.y / pad.B;
        const netSoil = fraction * net.force;
        const netSoilMoment = fraction * (net.moment - pad.columnX * net.force);
        const strapMoment = strap.moment + (strap.x - pad.columnX) * strap.force;
        const useEdgeFactor = path.openCount > 0;
        const vt = state.columnLoad - netSoil;
        // Represent possible unfavorable transfer at the perimeter as a demand screen.
        // The 1D model cannot apportion that action through the actual junction.
        const netShear = Math.abs(vt) + Math.abs(strap.force);
        const transferableMoment = Math.abs(strapMoment) + Math.abs(netSoilMoment);
        const effective = (useEdgeFactor ? 1.25 : 1) * netShear + 1.5 * transferableMoment / (path.y || EPS);
        const perimeter = path.perimeter * MM;
        const stress = effective * MM / (Math.max(perimeter, EPS) * d);
        const concrete = vt < -EPS ? Math.min(vcBottom, vcTop) : vcBottom;
        const adjacentConcrete = [path.xl - pad.x0, pad.x1 - path.xr, path.yl + pad.B / 2, pad.B / 2 - path.yr]
          .filter((_, side) => !path.open[side]);
        const developedPastCut = adjacentConcrete.length > 0
          && Math.min(...adjacentConcrete) * MM - inputs.footCover >= d;
        const enhancement = multiple > 0 && developedPastCut ? Math.max(1, 1.5 / multiple) : 1;
        const capacity = multiple === 0 ? vMax : Math.min(vMax, enhancement * concrete);
        const valid = perimeter > EPS && !path.opposite;
        return { caseId: designCase.id ?? 'U1', multiple, perimeter, stress, capacity, netSoil,
          force: effective, vMax, concrete, enhancement, vt, strapForce: strap.force, transferableMoment,
          bounds: path, label: `${multiple === 0 ? 'Column face' : `${multiple}d perimeter`} · ${path.label}`,
          valid, usage: stress / (capacity || EPS) };
      }));
  });
  const face = maxBy(sections.filter(({ multiple }) => multiple === 0), (p) => p.usage);
  const full = sections.filter(({ multiple }) => multiple === 1.5);
  const usableFull = full.filter(({ valid }) => valid);
  const closer = sections.filter(({ multiple, valid }) => multiple > 0 && multiple < 1.5 && valid);
  const nearScreen = closer.length ? maxBy(closer, (p) => p.usage) : null;
  const at1_5d = usableFull.length ? maxBy(usableFull, (p) => p.usage) : null;
  const critical = at1_5d ?? nearScreen ?? face;
  // The code's plain-concrete procedure checks the column face and first 1.5d perimeter.
  // Closer perimeters are listed as supplementary local-transfer diagnostics.
  const failed = face.usage > 1 + EPS || (at1_5d && at1_5d.usage > 1 + EPS);
  const screeningStatus = failed ? 'FAIL' : !at1_5d ? 'WARNING' : 'PASS';
  return {
    ...critical, critical: critical.label, face, at1_5d, nearScreen,
    status: screeningStatus, allPerimeters: sections, depth: d,
    detail: failed
      ? 'Screen exceeds the column-face or plain-concrete perimeter limit. Increase the pad depth or design a verified shear-reinforced detail.'
      : !at1_5d ? 'The 1.5d perimeter intersects opposite free edges. Confirm the applicable failure mechanism.'
        : 'Plain-concrete perimeter screen passes. Verify the actual strap-to-pad transfer detail separately.',
    trace: [
      trace('Punching depth d', 'Lesser of the two bottom mat depths', d, 'mm', refs.punching),
      trace('Governing effective perimeter u', 'Sum of concrete cut lengths excluding open edges', critical.perimeter, 'mm', 'BS 8110-1 §3.7.7.8 / Fig. 3.19'),
      trace('Net soil inside perimeter', '∫(qᵤ − factored distributed dead pressure) dA', critical.netSoil, 'kN', 'BS 8110-1 §3.11.3.3'),
      trace('Nominal column shear Vt', 'Pu − net soil inside perimeter', critical.vt, 'kN', refs.punching),
      trace('Transferred moment allowance', '|strap end moment translated to column| + |net soil moment inside perimeter|',
        critical.transferableMoment, 'kN·m', 'Conservative junction screening assumption'),
      trace('Effective shear Veff', 'edge factor × (|Vt| + |strap V|) + 1.5 × moment allowance / transverse perimeter side',
        critical.force, 'kN', 'Conservative envelope based on BS 8110-1 §3.7.6'),
      trace('Governing perimeter stress', 'v = Veff × 10³ / (u d)', critical.stress, 'N/mm²', 'BS 8110-1 §3.7.7.3'),
      trace('Near-column capacity factor', 'max(1, 1.5d / av) only when bars can continue ≥ d past the cut',
        critical.enhancement, '—', 'BS 8110-1 §§3.7.7.4, 3.4.5.8'),
      trace('Governing punching shear limit', 'min(vc × capacity factor, 0.8 √fcu, 5)',
        critical.capacity, 'N/mm²', 'BS 8110-1 §3.7.7.4 / Table 3.8'),
      trace('Column-face stress', 'vface = Veff,face × 10³ / (u₀ d)', face.stress, 'N/mm²', 'BS 8110-1 §§3.7.6.4, 3.7.7.2'),
      trace('Column-face stress limit', 'min(0.8 √fcu, 5)', vMax, 'N/mm²', 'BS 8110-1 §§3.7.6.4, 3.7.7.2'),
      ...(nearScreen ? [trace('Closer perimeter utilization', 'Supplementary v / capacity; review local transfer if greater than 1',
        nearScreen.usage, '—', 'BS 8110-1 §3.7.7.4, optional perimeter diagnostic')] : []),
    ],
  };
}

const emptyDemand = {
  moment: 0, caseId: '—', label: 'No projection with strip bending',
};

function designDirection(inputs, pad, cuts, axis) {
  const isX = axis === 'X';
  const h = pad.h * MM;
  const width = (isX ? pad.B : pad.L) * MM;
  const depth = h - inputs.footCover - inputs.footBar * (isX ? 0.5 : 1.5);
  const min = (isX ? -pad.B / 2 : pad.x0) * MM;
  const max = (isX ? pad.B / 2 : pad.x1) * MM;
  const center = (isX ? 0 : pad.columnX) * MM;
  const c = (isX ? pad.cy : pad.cx) * MM;
  const distribution = { min, max, center, halfZone: c / 2 + 1.5 * depth, threshold: 0.75 * c + 2.25 * depth };
  const demands = [emptyDemand, ...cuts.flatMap((cut) => [...cut.knots, ...cut.roots].map(cut.at))];
  const bottom = designMat(inputs, { width, h }, maxBy(demands, (p) => p.moment), 'bottom', depth, distribution);
  const top = designMat(inputs, { width, h }, maxBy(demands, (p) => -p.moment), 'top', depth, distribution);
  const oneWay = designOneWay(inputs, cuts, { bottom, top }, width, axis);
  const bond = anchorage(inputs, pad, [bottom, top], cuts, axis);
  const checks = [
    ...bottom.checks,
    ...top.checks,
    { label: 'one-way shear', status: oneWay.status, detail: oneWay.detail },
    { label: 'pad bar straight development', status: bond.status, detail: bond.detail },
  ].map((item) => ({ ...item, label: `${axis} ${item.label}` }));
  return {
    bottom, top, oneWay, bond, depth, checks,
    trace: [...bottom.trace, ...top.trace, ...oneWay.trace, ...bond.trace],
  };
}

function designPad(inputs, pad, cases, index) {
  const name = index === 0 ? 'External footing' : 'Internal footing';
  const { footCover: cover, footBar: diameter } = inputs;
  const aggregate = inputs.aggregate ?? 20;
  const requiredCover = Math.max(inputs.footCasting === 'earth' ? 75 : 50, diameter, aggregate);
  const minDepth = pad.h * MM - cover - 1.5 * diameter;
  if (minDepth <= EPS) return { name, checks: [
    check(`${name} effective depth`, false, 'Cover and crossing reinforcement leave no effective depth. Increase thickness or revise the cage.'),
  ], trace: [], x: null, y: null, punching: null };
  const xCuts = cases.flatMap((designCase) => longitudinalCuts(
    pad, designCase.pads[index], strapAction(designCase.beam, index), designCase.id ?? 'U1',
  ));
  const yCuts = cases.flatMap((designCase) => transverseCuts(pad, designCase.pads[index], designCase.id ?? 'U1'));
  const x = designDirection(inputs, pad, xCuts, 'X');
  const y = designDirection(inputs, pad, yCuts, 'Y');
  const punching = punchingDesign(inputs, pad, cases, index, { x, y });
  const anyTop = x.top.active || y.top.active;
  const stacking = 2 + Number(x.top.active) + Number(y.top.active);
  const cageFit = pad.h * MM >= 2 * cover + stacking * diameter + (anyTop ? 2 * aggregate / 3 : 0);
  const checks = [
    check('nominal cover', cover >= requiredCover,
      `${fmt(cover, 0)} mm entered; ${fmt(requiredCover, 0)} mm minimum on the ${inputs.footCasting === 'earth' ? 'direct-to-earth' : 'adequate-blinding'} basis.`),
    check('reinforcement layering', cageFit,
      `Thickness checked against ${stacking} bar layers, nominal cover, and the applicable vertical aggregate gap.`),
    ...(cover > 50 ? [warn('crack-width verification', 'Nominal cover exceeds 50 mm. Check crack width directly under BS 8110-2 §3.8.')] : []),
    ...x.checks, ...y.checks,
    { label: 'punching shear screen', status: punching.status, detail: punching.detail },
    warn('strap junction and column anchorage',
      `Verify bar paths, local struts and ties, and column starter development. The strip model uses equivalent pad-edge actions.${punching.nearScreen?.usage > 1 + EPS
        ? ` The supplementary ${punching.nearScreen.multiple}d perimeter utilization is ${fmt(punching.nearScreen.usage, 2)}.`
        : ''}`),
    ...(inputs.b / MM > pad.cy + EPS ? [warn('strap width exceeds column width',
      'Verify transverse face actions from the wider strap using a local model.')] : []),
  ].map((item) => ({ ...item, label: `${name} · ${item.label}` }));
  return {
    name, x, y, punching, checks, pad,
    trace: [
      trace('Column and beam actions', 'X cuts include signed pad-edge strap V and M; Y wings use peak net ULS pressure', null, '', refs.moment),
      ...x.trace.map((entry) => ({ ...entry, parameter: `X · ${entry.parameter}` })),
      ...y.trace.map((entry) => ({ ...entry, parameter: `Y · ${entry.parameter}` })),
      ...punching.trace,
    ],
  };
}

export function designFootings(inputs, analysis) {
  const pads = analysis?.geometry?.pads;
  const cases = analysis?.ultimateCases?.length ? analysis.ultimateCases : [analysis?.ultimate];
  if (pads?.length !== 2 || cases.some((designCase) => !designCase?.beam?.left || !designCase?.beam?.right
    || designCase?.pads?.length !== 2 || designCase.pads.some((state) => !state?.soil))) {
    return { external: null, internal: null, checks: [
      check('Footing design available', false, 'Resolve the model inputs and ultimate contact analysis before designing either pad.'),
    ] };
  }
  const designInputs = { ...inputs, footBar: inputs.footBar ?? 16, footCover: inputs.footCover ?? 50 };
  const [external, internal] = pads.map((pad, index) => designPad(designInputs, pad, cases, index));
  return { external, internal, checks: [...external.checks, ...internal.checks] };
}
