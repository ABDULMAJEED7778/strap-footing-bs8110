const K_LIMIT = 0.156;
const STEEL_FACTOR = 0.87;
const PRECISION = 1e-8;

const references = {
  flexure: 'BS 8110-1 §3.4.4.4',
  minimum: 'BS 8110-1 §3.12.5.3, Table 3.25',
  maximum: 'BS 8110-1 §3.12.6.1',
  concreteShear: 'BS 8110-1 §3.4.5.4, Table 3.8',
  shearStress: 'BS 8110-1 §3.4.5.2, Eq. 3',
  links: 'BS 8110-1 §3.4.5.3, Table 3.7',
  linkSpacing: 'BS 8110-1 §3.4.5.5',
  linkHook: 'BS 8110-1 §3.12.8.6',
  bond: 'BS 8110-1 §3.12.8.3–.4, Eq. 49, Table 3.26',
  curtailment: 'BS 8110-1 §3.12.9.1',
  barSpacing: 'BS 8110-1 §3.12.11.1',
  tensionSpacing: 'BS 8110-1 §3.12.11.2.3–.5, Table 3.28',
  cover: 'BS 8110-1 §3.3.1',
};

const positive = (value) => Number.isFinite(value) && value > 0;
const roundBarArea = (diameter) => Math.PI * diameter ** 2 / 4;
const mm = (value) => `${Number(value.toFixed(1))} mm`;
const row = (parameter, formula, result, unit, reference) => ({ parameter, formula, result, unit, reference });
const check = (label, passed, detail) => ({ label, status: passed ? 'PASS' : 'FAIL', detail });

export function minimumFlexureRatio(fy) {
  const bounded = Math.min(500, Math.max(250, fy));
  return 0.0013 + (500 - bounded) / 250 * (0.0024 - 0.0013);
}

export function designRectangularFlexure({ moment, b, h, d, fcu, fy, minimumRatio = minimumFlexureRatio(fy), providedArea }) {
  const sectionValid = [b, h, d, fcu, fy, minimumRatio].every(positive) && d < h && Number.isFinite(moment);
  const demand = Number.isFinite(moment) ? Math.abs(moment) : null;
  const K = sectionValid ? demand * 1e6 / (b * d ** 2 * fcu) : null;
  const canDesignSingle = sectionValid && K <= K_LIMIT + PRECISION;
  const leverArm = canDesignSingle ? Math.min(0.95 * d, d * (0.5 + Math.sqrt(0.25 - K / 0.9))) : null;
  const requiredArea = canDesignSingle ? demand * 1e6 / (STEEL_FACTOR * fy * leverArm) : null;
  const minimumArea = sectionValid ? minimumRatio * b * h : null;
  const designArea = canDesignSingle ? Math.max(requiredArea, minimumArea) : null;
  const maximumArea = sectionValid ? 0.04 * b * h : null;
  const reinforcementRatio = sectionValid && Number.isFinite(providedArea) ? 100 * providedArea / (b * h) : null;
  const tensionRatio = sectionValid && Number.isFinite(providedArea) ? 100 * providedArea / (b * d) : null;
  const pass = canDesignSingle && Number.isFinite(providedArea)
    && providedArea + PRECISION >= designArea && providedArea <= maximumArea + PRECISION;

  return {
    moment: demand, b, h, d, fcu, fy, K, Klimit: K_LIMIT, leverArm, requiredArea, minimumArea, designArea,
    providedArea: providedArea ?? null, maximumArea, reinforcementRatio, tensionRatio, pass, sectionValid, canDesignSingle,
    trace: [
      row('Normalized bending moment K', '|M| × 10⁶ / (b d² fcu)', K, '—', references.flexure),
      row('Singly reinforced limit K′', '0.156 for zero redistribution', K_LIMIT, '—', references.flexure),
      row('Lever arm z', 'min(0.95d, d[0.5 + √(0.25 − K / 0.9)])', leverArm, 'mm', references.flexure),
      row('Required tension steel As', '|M| × 10⁶ / (0.87 fy z)', requiredArea, 'mm²', references.flexure),
      row('Minimum tension steel', 'ρmin × b × h', minimumArea, 'mm²', references.minimum),
      row('Design steel area', 'max(As, As,min)', designArea, 'mm²', references.flexure),
      row('Provided tension steel', 'Selected arrangement', providedArea ?? null, 'mm²', references.flexure),
      row('Provided gross steel ratio', '100 As,prov / (b h)', reinforcementRatio, '%', references.maximum),
      row('Maximum tension steel', '0.04 × b × h', maximumArea, 'mm²', references.maximum),
    ],
  };
}

export function concreteShear({ fcu, b, d, area, withMinimumLinks = false }) {
  const valid = [fcu, b, d].every(positive) && Number.isFinite(area) && area >= 0;
  const steelRatio = valid ? Math.min(3, 100 * area / (b * d)) : null;
  const floor = withMinimumLinks ? 1 : 0.67;
  const alpha = valid ? Math.max(floor, (400 / d) ** 0.25) : null;
  const concreteFactor = valid ? Math.max(1, Math.cbrt(Math.min(fcu, 40) / 25)) : null;
  const stress = valid ? 0.79 / 1.25 * Math.cbrt(steelRatio) * alpha * concreteFactor : null;
  return {
    stress, steelRatio, alpha, concreteFactor,
    trace: [
      row('Tension steel ratio for shear', 'min(3, 100 As / (bv d))', steelRatio, '%', references.concreteShear),
      row('Shear depth factor', `max(${floor}, (400 / d)^¼)`, alpha, '—', references.concreteShear),
      row('Concrete strength factor', 'max(1, [min(fcu, 40) / 25]^⅓)', concreteFactor, '—', references.concreteShear),
      row('Concrete shear resistance vc', '(0.79 / 1.25) × steel ratio^⅓ × depth factor × strength factor', stress, 'N/mm²', references.concreteShear),
    ],
  };
}

export function bondDesign({ fy, fcu, diameter, barType = 'type2', inCompression = false, steelStress = STEEL_FACTOR * fy }) {
  const coefficients = { plain: [0.28, 0.35], type1: [0.40, 0.50], type2: [0.50, 0.63], fabric: [0.65, 0.81] };
  const coefficient = coefficients[barType]?.[Number(inCompression)] ?? null;
  const valid = [coefficient, fcu, diameter].every(positive) && Number.isFinite(steelStress) && steelStress >= 0;
  const bondStress = valid ? coefficient * Math.sqrt(fcu) : null;
  const requiredLength = valid ? steelStress * diameter / (4 * bondStress) : null;
  return {
    bondStress, requiredLength, coefficient,
    trace: [
      row('Bond coefficient β', `Table 3.26 value for ${barType} ${inCompression ? 'compression' : 'tension'} bond`, coefficient, '—', references.bond),
      row('Ultimate bond stress fbu', 'β √fcu', bondStress, 'N/mm²', references.bond),
      row('Straight development length', 'steel stress × bar diameter / (4 fbu)', requiredLength, 'mm', references.bond),
    ],
  };
}

function faceSteel(inputs, d, critical, endFace) {
  const { b, h, fcu, fy, bar, cover, link } = inputs;
  const aggregate = inputs.aggregate ?? 20;
  const minimumGap = Math.max(bar, aggregate + 5);
  const maximumGap = Math.min(300, 70000 / fy);
  const centrelines = b - 2 * (cover + link + bar / 2);
  const first = designRectangularFlexure({ moment: critical.value, b, h, d, fcu, fy });
  const barArea = roundBarArea(bar);
  const spacingCount = 1 + Math.ceil(Math.max(0, centrelines) / (maximumGap + bar));
  const requiredCount = first.designArea === null ? null : Math.max(2, spacingCount, Math.ceil(first.designArea / barArea));
  const clearGap = requiredCount === null ? null : centrelines / (requiredCount - 1) - bar;
  const maxCount = Math.max(0, Math.floor((centrelines + PRECISION) / (bar + minimumGap)) + 1);
  const cornerClear = cover + link;
  const maximumSpacingPass = requiredCount !== null && clearGap <= maximumGap + PRECISION && cornerClear <= maximumGap / 2 + PRECISION;
  const minimumSpacingPass = requiredCount !== null && clearGap + PRECISION >= minimumGap;
  const providedArea = minimumSpacingPass ? requiredCount * barArea : null;
  const evaluated = designRectangularFlexure({ moment: critical.value, b, h, d, fcu, fy, providedArea });
  const dPrime = cover + link + bar / 2;

  return {
    ...evaluated, pass: evaluated.pass && maximumSpacingPass && minimumSpacingPass, dPrime, cover, count: minimumSpacingPass ? requiredCount : 0,
    requiredCount, maxCount, diameter: bar, barArea, clearGap, minimumGap, maximumGap, cornerClear,
    minimumSpacingPass, maximumSpacingPass, signedMoment: critical.value, x: critical.x, caseId: critical.caseId,
    text: minimumSpacingPass ? `${requiredCount}Ø${bar} ${endFace}` : `Revise ${endFace.toLowerCase()} steel`,
    trace: [
      row('Governing design moment', `Envelope of ultimate ${endFace === 'TOP' ? 'hogging' : 'sagging'} moments (${critical.caseId ?? 'no sign demand'})`, critical.value, 'kN·m', 'Strap equilibrium'),
      row('Reinforcement centroid d′', 'cover + link diameter + main diameter / 2', dPrime, 'mm', references.cover),
      row('Effective depth d', 'h − d′', d, 'mm', references.flexure),
      row('Minimum gross steel ratio', 'Table 3.25 strengths, interpolated for intermediate fy', 100 * minimumFlexureRatio(fy), '%', references.minimum),
      ...evaluated.trace,
      row('Longitudinal bar count', 'max(2, round up As,design / area per bar, bars needed for maximum spacing)', requiredCount, 'bars', references.minimum),
      row('Actual clear spacing', '(b − 2d′) / (n − 1) − diameter', clearGap, 'mm', references.barSpacing),
      row('Minimum clear spacing', 'max(diameter, aggregate + 5)', minimumGap, 'mm', references.barSpacing),
      row('Maximum clear spacing', 'min(300, 70,000 / fy) with zero redistribution', maximumGap, 'mm', references.tensionSpacing),
      row('Concrete side face to nearest bar', 'cover + link diameter, limit half the maximum clear spacing', cornerClear, 'mm', references.tensionSpacing),
    ],
  };
}

function shearSteel(inputs, d, critical, top, bottom) {
  const { b, fcu, fyv, link, cover, bar } = inputs;
  const fyvUsed = Math.min(500, fyv);
  const V = Math.abs(critical.value);
  const stress = V * 1000 / (b * d);
  const maximumStress = Math.min(0.8 * Math.sqrt(fcu), 5);
  const vsMinimum = 0.4;
  const longitudinalArea = Math.min(top.providedArea ?? 0, bottom.providedArea ?? 0);
  const concrete = concreteShear({ fcu, b, d, area: longitudinalArea, withMinimumLinks: true });
  const legs = 2;
  const area = legs * roundBarArea(link);
  const minimumAreaPerSpacing = vsMinimum * b / (STEEL_FACTOR * fyvUsed);
  const requiredAreaPerSpacing = Math.max(vsMinimum, stress - concrete.stress) * b / (STEEL_FACTOR * fyvUsed);
  const maximumCodeSpacing = 0.75 * d;
  const maximumStrengthSpacing = area / requiredAreaPerSpacing;
  const maxSpacing = Math.min(maximumCodeSpacing, maximumStrengthSpacing);
  const practicalMinimum = Math.max(75, link + (inputs.aggregate ?? 20) + 5);
  const spacing = Math.floor((maxSpacing + PRECISION) / 25) * 25;
  const spacingPass = spacing >= practicalMinimum;
  const legSpacing = b - 2 * cover - link;
  const maxBarToLeg = Math.max(...[top, bottom].map((face) => {
    if (face.count < 2) return Infinity;
    const betweenBarCentres = b - 2 * face.dPrime;
    const legRelativeToFirstBar = face.dPrime - cover - link / 2;
    return legRelativeToFirstBar + betweenBarCentres * Math.floor((face.count - 1) / 2) / (face.count - 1);
  }));
  const transversePass = legSpacing > 0 && legSpacing <= d + PRECISION && maxBarToLeg <= 150 + PRECISION;
  const hookPass = bar >= link;
  const linkStress = spacingPass ? STEEL_FACTOR * fyvUsed * area / (spacing * b) : null;
  const resistanceStress = spacingPass ? concrete.stress + linkStress : null;
  const strengthPass = stress <= maximumStress + PRECISION && spacingPass && resistanceStress + PRECISION >= stress;
  const pass = strengthPass && transversePass && hookPass;

  return {
    V, signedShear: critical.value, x: critical.x, caseId: critical.caseId, b, d, stress, concreteStress: concrete.stress, vc: concrete.stress,
    maximumStress, fyvUsed, legs, diameter: link, area, Asv: area, minimumAreaPerSpacing, requiredAreaPerSpacing,
    maximumCodeSpacing, maximumStrengthSpacing, maxSpacing, spacing: spacingPass ? spacing : null, practicalMinimum,
    requiredArea: spacingPass ? requiredAreaPerSpacing * spacing : null, minimumArea: spacingPass ? minimumAreaPerSpacing * spacing : null,
    strengthPass, spacingPass, transversePass, hookPass, legSpacing, maxBarToLeg, pass, linkStress, resistanceStress,
    hookExtension: 8 * link, hookScheduleExtension: 10 * link,
    text: spacingPass && transversePass && hookPass && strengthPass ? `${legs}-leg Ø${link} @ ${spacing} mm c/c` : 'Revise shear link detail',
    trace: [
      row('Ultimate shear |V|', `Maximum absolute end or span shear (${critical.caseId})`, V, 'kN', 'Strap equilibrium'),
      row('Shear stress v', '|V| × 1,000 / (bv d)', stress, 'N/mm²', references.shearStress),
      row('Maximum permitted shear stress', 'min(0.8√fcu, 5)', maximumStress, 'N/mm²', references.shearStress),
      row('Steel area credited in both directions', 'min(As,top, As,bottom), continuous into both pads', longitudinalArea, 'mm²', references.concreteShear),
      ...concrete.trace,
      row('Design link yield strength', 'min(fyv, 500)', fyvUsed, 'N/mm²', 'BS 8110-1 §3.4.5.1'),
      row('Minimum link steel / spacing', '0.4 bv / (0.87 fyv)', minimumAreaPerSpacing, 'mm²/mm', references.links),
      row('Required link steel / spacing', 'bv × max(0.4, v − vc) / (0.87 fyv)', requiredAreaPerSpacing, 'mm²/mm', references.links),
      row('Selected link area', '2 × π × link diameter² / 4', area, 'mm²', references.links),
      row('Maximum link spacing by detailing', '0.75d', maximumCodeSpacing, 'mm', references.linkSpacing),
      row('Maximum link spacing by strength', 'Asv / required link steel per unit length', maximumStrengthSpacing, 'mm', references.links),
      row('Selected link spacing', 'Round down min(strength limit, 0.75d) to 25 mm, practical minimum 75 mm or aggregate clearance', spacingPass ? spacing : null, 'mm', references.linkSpacing),
      row('Required area at selected spacing', 'Selected spacing × (Asv/sv)req', spacingPass ? spacing * requiredAreaPerSpacing : null, 'mm²', references.links),
      row('Minimum area at selected spacing', 'Selected spacing × (Asv/sv)min', spacingPass ? spacing * minimumAreaPerSpacing : null, 'mm²', references.links),
      row('Distance between transverse legs', 'bv − 2 cover − link diameter, limit d', legSpacing, 'mm', references.linkSpacing),
      row('Farthest longitudinal bar from a leg', 'Nearest leg centreline distance, limit 150 mm', Number.isFinite(maxBarToLeg) ? maxBarToLeg : null, 'mm', references.linkSpacing),
      row('Provided shear resistance', 'vc + 0.87 fyv Asv / (sv bv)', resistanceStress, 'N/mm²', references.links),
      row('Closed link tail after 90° bend', '8 × link diameter around longitudinal bar at least as large as the link', 8 * link, 'mm', references.linkHook),
    ],
  };
}

function beamAnchorage(inputs, geometry, d, top, bottom) {
  const { fy, fcu, bar, cover, footCover, b, link } = inputs;
  const development = bondDesign({ fy, fcu, diameter: bar, barType: 'plain' });
  const requiredLength = Math.ceil(Math.max(development.requiredLength, d, 12 * bar));
  const endCover = Math.max(cover, footCover);
  const leftAvailable = geometry.pads[0].L * 1e3 - endCover;
  const rightAvailable = geometry.pads[1].L * 1e3 - endCover;
  const topZ = geometry.beam.top * 1000 - top.dPrime;
  const bottomZ = geometry.beam.base * 1000 + bottom.dPrime;
  const padCovers = geometry.pads.map((pad) => ({
    top: pad.top * 1000 - topZ - bar / 2,
    bottom: bottomZ - pad.base * 1000 - bar / 2,
    side: (pad.B * 1000 - b) / 2 + cover + link,
  }));
  const minimumPadCover = padCovers.map((pad) => Math.min(pad.top, pad.bottom, pad.side));
  const leftPass = leftAvailable + PRECISION >= requiredLength && minimumPadCover[0] + PRECISION >= footCover;
  const rightPass = rightAvailable + PRECISION >= requiredLength && minimumPadCover[1] + PRECISION >= footCover;
  const pass = leftPass && rightPass && top.count >= 2 && bottom.count >= 2;

  return {
    ...development, bondLength: development.requiredLength, requiredLength, leftAvailable, rightAvailable, endCover, leftPass, rightPass, pass,
    padCovers, minimumPadCover,
    text: pass ? `Continue both layers at least ${requiredLength} mm straight into each pad` : 'Revise connection to achieve full anchorage',
    trace: [
      ...development.trace,
      row('Design extension into each pad', 'Round up max(full-yield Lb, d, 12 × main diameter)', requiredLength, 'mm', references.curtailment),
      row('External pad straight length available', '1,000 L1 − max(beam cover, pad cover)', leftAvailable, 'mm', 'Measured from external pad face at gap'),
      row('Internal pad straight length available', '1,000 L2 − max(beam cover, pad cover)', rightAvailable, 'mm', 'Measured from internal pad face at gap'),
      row('External pad cover to straight bars', 'min(top, bottom, side nominal cover)', minimumPadCover[0], 'mm', references.cover),
      row('Internal pad cover to straight bars', 'min(top, bottom, side nominal cover)', minimumPadCover[1], 'mm', references.cover),
    ],
  };
}

function governing(cases, key, property, score, empty) {
  return cases.reduce((critical, { beam, id }) => {
    const candidate = beam[key];
    return score(candidate[property]) > score(critical.value)
      ? { value: candidate[property], x: candidate.x, caseId: id }
      : critical;
  }, empty);
}

export function designBeam(inputs, analysis) {
  const { b, h, fcu, fy, fyv, bar, link, cover, footCover } = inputs;
  const aggregate = inputs.aggregate ?? 20;
  const geometry = analysis?.geometry;
  const beam = analysis?.ultimate?.beam;
  const cases = analysis?.ultimateCases?.length ? analysis.ultimateCases : [{ id: 'ULS', beam }];
  const d = h - cover - link - bar / 2;
  const sectionReady = [b, h, fcu, fy, fyv, bar, link, cover, footCover, aggregate].every(positive)
    && fcu >= 25 && fy >= 250 && fy <= 500 && d > h / 2;
  const analysisReady = positive(beam?.L) && geometry?.beam && geometry.pads?.length === 2 && cases.every((item) => item.beam && [
    item.beam.positive?.M, item.beam.negative?.M, item.beam.maxShear?.V,
  ].every(Number.isFinite));

  if (!sectionReady || !analysisReady) {
    const detail = !sectionReady ? 'Check section depth, cover, bar sizes and material strengths.' : 'Complete the geometry and ultimate load analysis.';
    return { pass: false, valid: false, top: null, bottom: null, shear: null, anchorage: null, checks: [check('Strap design inputs', false, detail)], trace: [] };
  }

  const none = { value: 0, x: null, caseId: null };
  const positiveMoment = governing(cases, 'positive', 'M', (value) => value, none);
  const negativeMoment = governing(cases, 'negative', 'M', (value) => -value, none);
  const maximumShear = governing(cases, 'maxShear', 'V', Math.abs, { ...none, caseId: cases[0].id, x: beam.x0 });
  const top = faceSteel(inputs, d, negativeMoment, 'TOP');
  const bottom = faceSteel(inputs, d, positiveMoment, 'BOTTOM');
  const shear = shearSteel(inputs, d, maximumShear, top, bottom);
  const anchorage = beamAnchorage(inputs, geometry, d, top, bottom);
  shear.pass = shear.pass && anchorage.pass;
  const coverPass = cover >= Math.max(aggregate, link) && cover + link >= bar
    && aggregate <= Math.min(b, h) / 4;
  const sideBarsPass = h <= 750;
  const clearSpanPass = beam.L * 1000 >= 2 * d;
  const verticalGap = 2 * d - h - bar;
  const layerGapPass = verticalGap >= 2 * aggregate / 3;
  const momentDetail = (face) => face.canDesignSingle ? `${face.moment.toFixed(1)} kN·m · ${face.text}`
    : `K = ${face.K.toFixed(3)} exceeds ${K_LIMIT}. Increase the section or design for compression reinforcement.`;
  const spacingDetail = (face) => face.requiredCount === null ? 'Flexural design is outside the singly reinforced limit.'
    : `${face.requiredCount} bars required, ${face.maxCount} fit. Clear gap ${mm(face.clearGap)} against a permitted ${mm(face.minimumGap)} to ${mm(face.maximumGap)}. Maximum side face gap ${mm(face.maximumGap / 2)}.`;
  const enoughMinimumSteel = [top, bottom].every((face) => face.providedArea !== null && face.providedArea + PRECISION >= face.minimumArea);
  const belowMaximumSteel = [top, bottom].every((face) => face.providedArea !== null && face.providedArea <= face.maximumArea + PRECISION);
  const checks = [
    check('Strap beam span to depth', clearSpanPass, `Clear gap ${mm(beam.L * 1000)} against a normal-beam minimum of 2d = ${mm(2 * d)}.`),
    check('Strap beam flexure · top', top.pass, momentDetail(top)),
    check('Strap beam flexure · bottom', bottom.pass, momentDetail(bottom)),
    check('Strap minimum longitudinal reinforcement', enoughMinimumSteel, 'Provide the Table 3.25 rectangular flexure minimum on both faces for continuity.'),
    check('Strap maximum longitudinal reinforcement', belowMaximumSteel, 'Maximum 4% of gross concrete area on either face.'),
    check('Strap longitudinal bar spacing · top', top.minimumSpacingPass && top.maximumSpacingPass, spacingDetail(top)),
    check('Strap longitudinal bar spacing · bottom', bottom.minimumSpacingPass && bottom.maximumSpacingPass, spacingDetail(bottom)),
    check('Strap beam geometric cover', coverPass && layerGapPass, `Assumed formed or void-formed surfaces. Nominal link cover ${mm(cover)}, main bar cover ${mm(cover + link)}, clear gap between layers ${mm(verticalGap)}.`),
    check('Strap side-face reinforcement', sideBarsPass, sideBarsPass ? 'Overall depth ≤ 750 mm. The depth trigger for side-face bars is clear.' : 'Provide side-face bars to §3.12.5.4 and §3.12.11.2.6. Their layout requires a separate check.'),
    check('Strap beam shear', shear.strengthPass && anchorage.pass, `v = ${shear.stress.toFixed(3)} N/mm² against a concrete web limit of ${shear.maximumStress.toFixed(3)} N/mm². Shear steel credit requires longitudinal anchorage.`),
    check('Strap stirrup spacing', shear.spacingPass && shear.transversePass, `Longitudinal limit ${mm(shear.maxSpacing)}. Two link legs are limited to d apart and a bar must be within 150 mm of a leg.`),
    check('Strap link anchorage geometry', shear.hookPass, `Wrap 90° around a longitudinal bar at least Ø${link} and extend at least ${mm(shear.hookExtension)} past the bend.`),
    check('Strap anchorage · both pads', anchorage.pass, `${mm(anchorage.requiredLength)} required against ${mm(anchorage.leftAvailable)} external and ${mm(anchorage.rightAvailable)} internal. Minimum continuation cover ${mm(Math.min(...anchorage.minimumPadCover))} with ${mm(footCover)} required. Plain-bar bond coefficient used where pad confinement is unspecified.`),
  ];

  return {
    pass: checks.every(({ status }) => status === 'PASS'), valid: true, b, h, d, cover, top, bottom, shear, anchorage, checks,
    demands: { positive: positiveMoment, negative: negativeMoment, maxShear: maximumShear },
    trace: [...top.trace, ...bottom.trace, ...shear.trace, ...anchorage.trace],
  };
}
