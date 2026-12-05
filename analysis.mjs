const option = (value, label) => ({ value, label });
const field = (key, label, unit, step, min, max, help) => ({ key, label, unit, step, min, max, help });
const select = (key, label, options, help) => ({ key, label, options, help });

export const DEFAULT_INPUTS = Object.freeze({
  B1: 2.2, L1: 2.2, h1: 0.68, Df1: 1.25,
  B2: 2.2, L2: 2.2, h2: 0.68, Df2: 1.25,
  c1x: 0.4, c1y: 0.4, c2x: 0.4, c2y: 0.4, edgeSetback: 0.10,
  b: 300, h: 600, cover: 50, bar: 20, link: 10, span: 4.2,
  footCover: 75, footBar: 16, footCasting: 'earth', aggregate: 20,
  fcu: 30, fy: 460, fyv: 250, gammaC: 24, gammaSoil: 18,
  qa: 180, qult: 540, fs: 3, bearingMode: 'allowable', bearingBasis: 'gross',
  groundwater: null, overburden: 'include', soilRatio: 1,
  dead1: 160, live1: 55, otherDead1: 0, otherLive1: 0,
  dead2: 180, live2: 60, otherDead2: 0, otherLive2: 0,
});

export const INPUT_GROUPS = [
  { label: 'Exterior footing and column', fields: [
    field('L1', 'Pad length along strap', 'm', 0.05, 0.25, 20),
    field('B1', 'Pad transverse width', 'm', 0.05, 0.25, 20),
    field('h1', 'Pad thickness', 'm', 0.025, 0.15, 4),
    field('Df1', 'Founding depth below ground', 'm', 0.05, 0.15, 15),
    field('c1x', 'Column size along strap', 'm', 0.025, 0.1, 5),
    field('c1y', 'Column transverse size', 'm', 0.025, 0.1, 5),
    field('edgeSetback', 'Exterior column face setback', 'm', 0.025, 0, 10, 'Distance from the exterior pad edge to the near face of the column.'),
  ] },
  { label: 'Interior footing and column', fields: [
    field('L2', 'Pad length along strap', 'm', 0.05, 0.25, 20),
    field('B2', 'Pad transverse width', 'm', 0.05, 0.25, 20),
    field('h2', 'Pad thickness', 'm', 0.025, 0.15, 4),
    field('Df2', 'Founding depth below ground', 'm', 0.05, 0.15, 15),
    field('c2x', 'Column size along strap', 'm', 0.025, 0.1, 5),
    field('c2y', 'Column transverse size', 'm', 0.025, 0.1, 5),
  ] },
  { label: 'Strap beam and reinforcement', fields: [
    field('span', 'Column centre-to-centre', 'm', 0.05, 0.25, 50),
    field('b', 'Strap width', 'mm', 25, 125, 2500),
    field('h', 'Strap overall depth', 'mm', 25, 150, 2500),
    field('cover', 'Strap cover to links', 'mm', 5, 20, 150),
    field('bar', 'Strap main bar diameter', 'mm', 1, 10, 40, 'Typical diameters are 12, 16, 20, 25 and 32 mm.'),
    field('link', 'Strap link diameter', 'mm', 1, 6, 20, 'Typical diameters are 8, 10, 12 and 16 mm.'),
    field('footCover', 'Footing cover to outermost bars', 'mm', 5, 25, 150),
    field('footBar', 'Footing bar diameter', 'mm', 1, 10, 40),
    select('footCasting', 'Footing casting surface', [option('earth', 'Directly against earth'), option('blinding', 'Adequate blinding')], 'Affects the nominal footing cover check.'),
  ] },
  { label: 'Exterior column characteristic loads', fields: [
    field('dead1', 'Permanent load', 'kN', 5, 0, 100000),
    field('live1', 'Imposed load', 'kN', 5, 0, 100000),
    field('otherDead1', 'Other permanent load', 'kN', 5, 0, 100000),
    field('otherLive1', 'Other imposed load', 'kN', 5, 0, 100000),
  ] },
  { label: 'Interior column characteristic loads', fields: [
    field('dead2', 'Permanent load', 'kN', 5, 0, 100000),
    field('live2', 'Imposed load', 'kN', 5, 0, 100000),
    field('otherDead2', 'Other permanent load', 'kN', 5, 0, 100000),
    field('otherLive2', 'Other imposed load', 'kN', 5, 0, 100000),
  ] },
  { label: 'Concrete and steel', fields: [
    field('fcu', 'Concrete cube strength, fcu', 'N/mm²', 1, 25, 50),
    field('fy', 'Main steel yield strength, fy', 'N/mm²', 1, 250, 500),
    field('fyv', 'Link steel yield strength, fyv', 'N/mm²', 1, 250, 500),
    field('gammaC', 'Concrete unit weight', 'kN/m³', 0.5, 20, 28),
    field('aggregate', 'Nominal aggregate size', 'mm', 1, 8, 40),
  ] },
  { label: 'Soil and founding conditions', fields: [
    select('bearingMode', 'Bearing capacity input', [option('allowable', 'Enter allowable pressure'), option('ultimate', 'Enter ultimate pressure and factor of safety')]),
    select('bearingBasis', 'Bearing pressure basis', [option('gross', 'Gross'), option('net', 'Net')], 'Use the bearing basis defined in the geotechnical report.'),
    field('qa', 'Allowable service bearing pressure', 'kN/m²', 5, 1, 10000),
    field('qult', 'Ultimate bearing pressure', 'kN/m²', 5, 1, 30000),
    field('fs', 'Geotechnical factor of safety', '—', 0.1, 1, 20),
    field('gammaSoil', 'Soil unit weight', 'kN/m³', 0.5, 10, 27),
    field('soilRatio', 'Interior / exterior soil stiffness', '—', 0.05, 0.05, 20, 'Use equal stiffness for the illustrative case. Review the relative stiffness with the geotechnical engineer.'),
    select('overburden', 'Soil above pads', [option('include', 'Include cover soil weight'), option('omit', 'Omit cover soil weight')]),
    field('groundwater', 'Groundwater depth below ground', 'm', 0.05, 0, 150, 'Optional. A water table within founding depth requires a separate uplift and effective-stress model.'),
  ] },
];

const settings = INPUT_GROUPS.flatMap(group => group.fields);
const patterns = [
  { id: 1, label: 'Both columns imposed', flags: [1, 1] },
  { id: 2, label: 'Exterior column imposed', flags: [1, 0] },
  { id: 3, label: 'Interior column imposed', flags: [0, 1] },
  { id: 4, label: 'Permanent loads only', flags: [0, 0] },
];
const epsilon = 1e-10;

function validateInputs(source) {
  const errors = [];
  const input = {};
  for (const setting of settings) {
    const { key, label, options, min, max } = setting;
    const value = source[key];
    const inactive = (key === 'qa' && source.bearingMode === 'ultimate') ||
      (['qult', 'fs'].includes(key) && source.bearingMode === 'allowable');
    if (options) {
      input[key] = value;
      if (!options.some(option => option.value === value)) errors.push(`${label}: choose a listed option.`);
    } else if (value == null || (typeof value === 'string' && value.trim() === '')) {
      input[key] = null;
      if (key !== 'groundwater' && !inactive) errors.push(`${label} is required.`);
    } else {
      input[key] = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
      if (!inactive && (!Number.isFinite(input[key]) || input[key] < min || input[key] > max)) {
        errors.push(`${label} must be between ${min} and ${max}${setting.unit === '—' ? '' : ` ${setting.unit}`}.`);
      }
    }
  }
  return { input, errors };
}

function geometryOf(input, errors) {
  const column1 = input.edgeSetback + input.c1x / 2;
  const column2 = column1 + input.span;
  const padStarts = [0, column2 - input.L2 / 2];
  const pads = [column1, column2].map((columnX, i) => {
    const n = i + 1;
    const x0 = padStarts[i];
    const { [`B${n}`]: B, [`L${n}`]: L, [`h${n}`]: h, [`Df${n}`]: Df, [`c${n}x`]: cx, [`c${n}y`]: cy } = input;
    return { id: n, name: i === 0 ? 'Exterior footing' : 'Interior footing', x0, x1: x0 + L, xc: x0 + L / 2,
      columnX, L, B, h, Df, cx, cy, top: h - Df, base: -Df, area: B * L };
  });
  const [outer, inner] = pads;
  const beamTop = Math.min(outer.top, inner.top) - Math.max(0, input.footCover - input.cover - input.link) / 1000;
  const beam = { x0: outer.x1, x1: inner.x0, L: inner.x0 - outer.x1, b: input.b / 1000,
    h: input.h / 1000, top: beamTop, base: beamTop - input.h / 1000 };
  const clearColumnSpan = input.span - (outer.cx + inner.cx) / 2;

  if (beam.L <= epsilon) errors.push('Footings overlap or touch. Provide a clear gap between the facing pad edges.');
  if (clearColumnSpan <= epsilon) errors.push('Column faces overlap or touch. Increase column spacing.');
  for (const pad of pads) {
    if (pad.top > epsilon) errors.push(`${pad.name}: thickness exceeds the founding depth.`);
    if (pad.columnX - pad.cx / 2 < pad.x0 - epsilon || pad.columnX + pad.cx / 2 > pad.x1 + epsilon || pad.cy > pad.B + epsilon) {
      errors.push(`${pad.name}: the full column footprint must fit on the pad.`);
    }
    if (beam.b > pad.B + epsilon || beam.base < pad.base - epsilon) {
      errors.push(`${pad.name}: the straight strap section must fit inside both pad faces. Check strap depth, pad thickness and founding levels.`);
    }
    const beamBottomCover = (beam.base - pad.base) * 1000 + input.cover + input.link;
    if (beamBottomCover < input.footCover - epsilon) errors.push(`${pad.name}: strap bars extending into the pad do not have the specified bottom cover.`);
    if (2 * input.footCover + 4 * input.footBar >= pad.h * 1000 || 2 * input.footCover + input.footBar >= Math.min(pad.B, pad.L) * 1000) {
      errors.push(`${pad.name}: the pad dimensions cannot fit the selected cover and two-directional reinforcement.`);
    }
    if (input.groundwater != null && input.groundwater < pad.Df - epsilon) {
      errors.push(`${pad.name}: the water table is above the pad base. A buoyancy and effective-stress model is required.`);
    }
  }
  if (input.b <= 2 * (input.cover + input.link + input.bar) || input.h <= 2 * (input.cover + input.link + input.bar)) {
    errors.push('Strap dimensions cannot fit the selected cover, links and opposite bars.');
  }

  return { pads, beam, columnSpan: input.span, clearColumnSpan };
}

function caseLoads(input, geometry, pattern, isUltimate) {
  const permanent = isUltimate ? 1.4 : 1;
  const imposed = isUltimate ? 1.6 : 1;
  const columns = geometry.pads.map((_, i) => {
    const n = i + 1;
    const characteristicPermanent = input[`dead${n}`] + input[`otherDead${n}`];
    const characteristicImposed = input[`live${n}`] + input[`otherLive${n}`];
    const factoredPermanent = permanent * characteristicPermanent;
    const factoredImposed = imposed * pattern.flags[i] * characteristicImposed;
    return { permanent: factoredPermanent, imposed: factoredImposed, total: factoredPermanent + factoredImposed,
      characteristicPermanent, characteristicImposed };
  });
  const footings = geometry.pads.map(pad => {
    const concreteVolume = pad.area * pad.h;
    const coverVolume = input.overburden === 'include' ? (pad.area - pad.cx * pad.cy) * Math.max(0, -pad.top) : 0;
    const concrete = permanent * concreteVolume * input.gammaC;
    const overburden = permanent * coverVolume * input.gammaSoil;
    const total = concrete + overburden;
    return { concrete, overburden, total, pressure: total / pad.area, concreteVolume, coverVolume };
  });
  const { beam, pads } = geometry;
  const w = permanent * beam.b * beam.h * input.gammaC;
  const beamTotal = w * beam.L;
  const totals = pads.map((pad, i) => ({ force: footings[i].total + columns[i].total,
    moment: footings[i].total * pad.xc + columns[i].total * pad.columnX }));
  const total = totals.reduce((sum, pad) => sum + pad.force, beamTotal);
  const firstMoment = totals.reduce((sum, pad) => sum + pad.moment, beamTotal * (beam.x0 + beam.x1) / 2);
  return { factors: { permanent, imposed, columnImposed: pattern.flags.map(flag => imposed * flag) },
    columns, footings, beam: { w, total: beamTotal }, total, firstMoment, resultantX: firstMoment / total };
}

/** Integrate gross compression pressure across the full pad width and any x interval. */
export function pressureIntegral(soil, pad, a = pad.x0, b = pad.x1) {
  const x0 = Math.max(a, soil.x0);
  const x1 = Math.min(b, soil.x1);
  const length = x1 - x0;
  if (length <= 0) return { force: 0, moment: 0 };
  const slope = (soil.q1 - soil.q0) / (soil.x1 - soil.x0);
  const q0 = soil.q0 + slope * (x0 - soil.x0);
  const q1 = soil.q0 + slope * (x1 - soil.x0);
  const force = pad.B * length * (q0 + q1) / 2;
  const moment = force * x0 + pad.B * length ** 2 * (q0 + 2 * q1) / 6;
  return { force, moment };
}

function contactProfile(pad, about, slope, stiffness) {
  const p0 = 1 + slope * (pad.x0 - about);
  const p1 = 1 + slope * (pad.x1 - about);
  if (Math.max(p0, p1) <= 0) return { x0: pad.x0, x1: pad.x0, q0: 0, q1: 0 };
  return {
    x0: p0 >= 0 ? pad.x0 : about - 1 / slope,
    x1: p1 >= 0 ? pad.x1 : about - 1 / slope,
    q0: stiffness * Math.max(0, p0),
    q1: stiffness * Math.max(0, p1),
  };
}

function solveContact(geometry, loads, soilRatio) {
  const { pads } = geometry;
  const about = loads.resultantX;
  const trial = slope => {
    const contact = pads.map((pad, i) => contactProfile(pad, about, slope, i ? soilRatio : 1));
    const reaction = contact.map((soil, i) => pressureIntegral(soil, pads[i]));
    const residual = reaction.reduce((sum, part) => sum + (part.moment - about * part.force), 0);
    return { contact, reaction, residual };
  };
  // The first moment about the applied resultant increases monotonically with
  // the slope. Normalizing displacement to 1 at that point fixes the shape
  // while leaving the pressure scale to be found from vertical equilibrium.
  let low = -1 / (pads[1].x1 - pads[0].x0);
  let high = -low;
  for (let i = 0; i < 64 && trial(low).residual > 0; i++) low *= 2;
  for (let i = 0; i < 64 && trial(high).residual < 0; i++) high *= 2;
  for (let i = 0; i < 72; i++) {
    const mid = (low + high) / 2;
    if (trial(mid).residual < 0) low = mid;
    else high = mid;
  }
  const solved = trial((low + high) / 2);
  const scale = loads.total / solved.reaction.reduce((sum, part) => sum + part.force, 0);
  return solved.contact.map(soil => ({ ...soil, q0: soil.q0 * scale, q1: soil.q1 * scale }));
}

const status = pass => pass ? 'PASS' : 'FAIL';

function analyzeCase(input, geometry, bearing, pattern, isUltimate) {
  const loads = caseLoads(input, geometry, pattern, isUltimate);
  const contact = solveContact(geometry, loads, input.soilRatio);
  const pads = geometry.pads.map((pad, i) => {
    const soil = contact[i];
    const { force: reaction, moment: firstMoment } = pressureIntegral(soil, pad);
    const resultantX = reaction > 0 ? firstMoment / reaction : null;
    const eccentricity = resultantX === null ? null : resultantX - pad.xc;
    const fullContact = soil.x1 - soil.x0 >= pad.L - epsilon;
    const qMax = Math.max(soil.q0, soil.q1);
    const qMin = fullContact ? Math.min(soil.q0, soil.q1) : 0;
    const contactLength = soil.x1 - soil.x0;
    const effectiveLength = eccentricity === null ? 0 : Math.max(0, pad.L - 2 * Math.abs(eccentricity));
    const effectiveArea = effectiveLength * pad.B;
    const qEffective = effectiveArea > 0 ? reaction / effectiveArea : 0;
    const centredMoment = firstMoment - reaction * pad.xc;
    const { concrete: footingLoad, overburden: overburdenLoad, total: distributedLoad, pressure: distributedPressure } = loads.footings[i];
    const columnLoad = loads.columns[i].total;
    const strapAction = reaction - distributedLoad - columnLoad;
    const result = { soil, reaction, firstMoment, centredMoment, resultantX, eccentricity, footingLoad, overburdenLoad,
      columnLoad, distributedLoad, distributedPressure, strapAction, qMax, qMin, contactLength, effectiveLength, effectiveArea, qEffective, fullContact };
    if (!isUltimate) {
      const surcharge = bearing.basis === 'net' ? input.gammaSoil * pad.Df : 0;
      const pressure = Math.max(0, qMax - surcharge);
      const equivalentPressure = Math.max(0, qEffective - surcharge);
      const utilization = Math.max(pressure, equivalentPressure) / bearing.qa;
      result.bearing = { qMax: pressure, qMin, qEffective: equivalentPressure, utilization, status: status(utilization <= 1 + epsilon),
        contactStatus: status(fullContact), surcharge };
    }
    return result;
  });

  const { x0, x1, L } = geometry.beam;
  const [outside] = geometry.pads;
  const [exterior] = pads;
  const w = loads.beam.w;
  const leftV = exterior.strapAction;
  const leftM = exterior.reaction * x0 - exterior.firstMoment - exterior.columnLoad * (x0 - outside.columnX) -
    exterior.distributedLoad * (x0 - outside.xc);
  const cutAt = x => {
    const offset = x - x0;
    return { x, V: leftV - w * offset, M: leftM + leftV * offset - w * offset ** 2 / 2 };
  };
  const left = cutAt(x0);
  const right = cutAt(x1);
  const momentCuts = [left, right];
  const zeroV = x0 + leftV / w;
  if (zeroV > x0 && zeroV < x1) momentCuts.push(cutAt(zeroV));
  const maxM = momentCuts.reduce((a, b) => a.M > b.M ? a : b);
  const minM = momentCuts.reduce((a, b) => a.M < b.M ? a : b);
  const maxShear = Math.abs(left.V) >= Math.abs(right.V) ? left : right;
  const positive = maxM.M > 0 ? { x: maxM.x, M: maxM.M } : { x: null, M: 0 };
  const negative = minM.M < 0 ? { x: minM.x, M: minM.M } : { x: null, M: 0 };
  const points = Array.from({ length: 41 }, (_, i) => cutAt(x0 + L * i / 40));
  const beam = { x0, x1, L, w, left, right, positive, negative, maxShear, axial: 0, points,
    critical: momentCuts, sectionForces: cutAt };
  const vertical = pads.reduce((sum, pad) => sum + pad.reaction, 0) - loads.total;
  const moment = pads.reduce((sum, pad) => sum + pad.firstMoment, 0) - loads.firstMoment;
  const equilibrium = { vertical, moment, status: status(Math.abs(vertical) <= Math.max(1, loads.total) * 1e-9 &&
    Math.abs(moment) <= Math.max(1, loads.firstMoment) * 1e-9) };
  return { id: `${isUltimate ? 'U' : 'S'}${pattern.id}`, label: pattern.label, pads, beam, equilibrium, loads };
}

export function analyze(rawInputs = DEFAULT_INPUTS) {
  const { input, errors } = validateInputs(rawInputs);
  const warnings = [];
  if (errors.length) return { valid: false, errors, warnings };
  const geometry = geometryOf(input, errors);
  if (errors.length) return { valid: false, errors, warnings };
  const qa = input.bearingMode === 'ultimate' ? input.qult / input.fs : input.qa;
  const bearing = { qa, basis: input.bearingBasis, mode: input.bearingMode };
  const serviceCases = patterns.map(pattern => analyzeCase(input, geometry, bearing, pattern, false));
  const ultimateCases = patterns.map(pattern => analyzeCase(input, geometry, bearing, pattern, true));
  const service = serviceCases[0];
  const ultimate = ultimateCases[0];
  bearing.pads = geometry.pads.map((pad, i) => {
    const governing = serviceCases.reduce((a, b) => a.pads[i].bearing.utilization >= b.pads[i].bearing.utilization ? a : b);
    const contactCase = serviceCases.reduce((a, b) => a.pads[i].contactLength <= b.pads[i].contactLength ? a : b);
    if (!contactCase.pads[i].fullContact) warnings.push(`${pad.name}: loss of full soil contact in service case ${contactCase.id}.`);
    if (ultimateCases.some(loadCase => !loadCase.pads[i].fullContact)) warnings.push(`${pad.name}: partial or zero contact in at least one ultimate load pattern.`);
    return { ...governing.pads[i].bearing, ...{ caseId: governing.id, contactCaseId: contactCase.id,
      contactStatus: contactCase.pads[i].bearing.contactStatus } };
  });
  bearing.status = status(bearing.pads.every(pad => pad.status === 'PASS'));
  bearing.contactStatus = status(bearing.pads.every(pad => pad.contactStatus === 'PASS'));
  if ([...serviceCases, ...ultimateCases].some(item => item.equilibrium.status === 'FAIL')) {
    errors.push('Numerical statics check failed. Recheck geometry and input magnitudes.');
    return { valid: false, errors, warnings };
  }
  return { valid: true, errors, warnings, input, geometry, service, ultimate, serviceCases, ultimateCases, bearing,
    loads: { service: service.loads, ultimate: ultimate.loads } };
}
