import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze, DEFAULT_INPUTS, pressureIntegral } from './analysis.mjs';
import { designBeam } from './beam-design.mjs';
import { designFootings } from './footing-design.mjs';
import { actionDrawing, crossSectionDrawing, planDrawing, sectionDrawing } from './drawings.mjs';

function setup(overrides = {}) {
  const inputs = { ...DEFAULT_INPUTS, ...overrides };
  const analysis = analyze(inputs);
  assert.equal(analysis.valid, true, analysis.errors.join(' '));
  return { inputs, analysis, beam: designBeam(inputs, analysis), footings: designFootings(inputs, analysis) };
}

function near(actual, expected, tolerance = .000001) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    `Expected ${actual} to be within ${tolerance} of ${expected}`);
}

test('sample actions and computed reinforcement', () => {
  const { analysis, beam, footings } = setup();
  near(analysis.bearing.pads[0].qMax, 87.915, .005);
  near(analysis.bearing.pads[1].qMax, 71.343, .005);
  near(analysis.ultimate.beam.negative.M, -160.784, .005);
  near(analysis.geometry.beam.L, 1.2);
  assert.equal(beam.top.text, '3Ø20 TOP');
  assert.equal(beam.bottom.text, '2Ø20 BOTTOM');
  assert.equal(beam.shear.spacing, 275);
  assert.equal(footings.external.punching.status, 'PASS');
  assert.equal(footings.internal.punching.status, 'PASS');
  assert.equal([...beam.checks, ...footings.checks].filter(check => check.status === 'FAIL').length, 0);
});

test('force and moment equilibrium, characteristic/factored load factors and no double-counted strap mass', () => {
  const { analysis, inputs } = setup();
  const { pads, beam } = analysis.geometry;
  for (const loadCase of [...analysis.serviceCases, ...analysis.ultimateCases]) {
    const { loads, pads: states } = loadCase;
    near(loadCase.equilibrium.vertical, 0);
    near(loadCase.equilibrium.moment, 0);
    const sum = states.reduce((result, state, i) => {
      const { force } = pressureIntegral(state.soil, pads[i]);
      near(force, state.reaction);
      return result + force;
    }, 0);
    near(sum, loads.total);
    near(loads.footings[0].concrete, pads[0].B * pads[0].L * pads[0].h * inputs.gammaC * loads.factors.permanent);
    near(loads.beam.total, beam.L * beam.b * beam.h * inputs.gammaC * loads.factors.permanent);
    near(loadCase.beam.left.V - loadCase.beam.right.V, loads.beam.total);
  }
  near(analysis.service.loads.columns[0].total, inputs.dead1 + inputs.live1);
  near(analysis.ultimate.loads.columns[0].total, 1.4 * inputs.dead1 + 1.6 * inputs.live1);
  near(analysis.ultimateCases[1].loads.columns[1].imposed, 0);
});

test('bearing definitions, failed pressure and compression-only contact', () => {
  const direct = setup();
  const converted = setup({ bearingMode: 'ultimate', qult: 540, fs: 3 });
  near(converted.analysis.bearing.qa, direct.analysis.bearing.qa);
  const net = setup({ bearingBasis: 'net' });
  near(net.analysis.bearing.pads[0].qMax, direct.analysis.bearing.pads[0].qMax - direct.inputs.gammaSoil * direct.inputs.Df1);
  assert.equal(setup({ qa: 40 }).analysis.bearing.status, 'FAIL');
  const eccentric = setup({ dead1: 3800, live1: 0, dead2: 0, live2: 0 });
  assert.ok(eccentric.analysis.service.pads.some(state => !state.fullContact));
  assert.equal(eccentric.analysis.bearing.contactStatus, 'FAIL');
  for (const state of eccentric.analysis.service.pads) {
    assert.ok(state.soil.q0 >= 0 && state.soil.q1 >= 0);
    assert.ok(state.effectiveArea >= 0);
  }
});

test('recalculates geometry, actions, drawings and detailing from edited inputs', () => {
  const base = setup();
  const shape = planDrawing(base.analysis.geometry);
  const section = sectionDrawing(base.analysis, base.beam, base.footings, base.analysis.ultimate);
  const moment = actionDrawing(base.analysis.ultimate.beam);
  const cross = crossSectionDrawing(base.inputs, base.beam);
  const variations = [
    [{ B1: 2.4 }, model => planDrawing(model.analysis.geometry), shape],
    [{ L1: 2.3 }, model => planDrawing(model.analysis.geometry), shape],
    [{ c1x: .45 }, model => planDrawing(model.analysis.geometry), shape],
    [{ span: 4.5 }, model => planDrawing(model.analysis.geometry), shape],
    [{ b: 350 }, model => crossSectionDrawing(model.inputs, model.beam), cross],
    [{ h: 565 }, model => crossSectionDrawing(model.inputs, model.beam), cross],
    [{ cover: 45 }, model => crossSectionDrawing(model.inputs, model.beam), cross],
    [{ Df1: 1.26, Df2: 1.26 }, model => sectionDrawing(model.analysis, model.beam, model.footings, model.analysis.ultimate), section],
    [{ dead1: 230 }, model => actionDrawing(model.analysis.ultimate.beam), moment],
    [{ fcu: 40 }, model => model.beam.top.requiredArea, base.beam.top.requiredArea],
    [{ fy: 500 }, model => model.beam.top.requiredArea, base.beam.top.requiredArea],
    [{ bar: 25 }, model => model.beam.top.text, base.beam.top.text]
  ];
  for (const [change, extract, oldValue] of variations) {
    const updated = extract(setup(change));
    assert.notEqual(updated, oldValue, JSON.stringify(change));
    if (typeof updated === 'string') assert.doesNotMatch(updated, /NaN|undefined|Infinity/);
  }
});

test('invalid geometry, groundwater, blank data and deep beam are flagged', () => {
  for (const patch of [{ span: 2 }, { B1: null }, { groundwater: .8 }, { fcu: 0 }]) {
    const invalid = analyze({ ...DEFAULT_INPUTS, ...patch });
    assert.equal(invalid.valid, false);
    assert.ok(invalid.errors.length);
  }
  const shortSpan = setup({ L1: 2.45 });
  assert.ok(shortSpan.beam.checks.some(check => check.status === 'FAIL' && /span|section/i.test(check.label)));
});

test('independent full-contact stiffness solution reproduces each pad reaction and peak pressure', () => {
  const { inputs, analysis } = setup({ soilRatio: 1.2, B2: 2.4 });
  const pads = analysis.geometry.pads;
  const stiffness = [1, inputs.soilRatio];
  const area = pads.reduce((sum, p, i) => sum + stiffness[i] * p.area, 0);
  const first = pads.reduce((sum, p, i) => sum + stiffness[i] * p.area * p.xc, 0);
  const second = pads.reduce((sum, p, i) => sum + stiffness[i] * p.area * (p.xc ** 2 + p.L ** 2 / 12), 0);
  const determinant = area * second - first ** 2;
  for (const c of [...analysis.serviceCases, ...analysis.ultimateCases]) {
    const intercept = (second * c.loads.total - first * c.loads.firstMoment) / determinant;
    const slope = (area * c.loads.firstMoment - first * c.loads.total) / determinant;
    pads.forEach((pad, i) => {
      const pressure = x => stiffness[i] * (intercept + slope * x);
      assert.ok(Math.min(pressure(pad.x0), pressure(pad.x1)) > 0);
      near(c.pads[i].reaction, pad.area * pressure(pad.xc));
      near(c.pads[i].qMax, Math.max(pressure(pad.x0), pressure(pad.x1)));
    });
  }
});

test('symmetric centred pads reproduce a uniformly loaded transverse cantilever and equal beam end moments', () => {
  const { analysis, footings } = setup({ edgeSetback: 0.9, dead1: 200, dead2: 200, live1: 0, live2: 0 });
  const { pads, beam } = analysis.geometry;
  const loads = analysis.ultimate.loads;
  const grossPressure = loads.total / (2 * pads[0].area);
  const netPressure = grossPressure - loads.footings[0].pressure;
  const wing = (pads[0].B - pads[0].cy) / 2;
  for (const footing of [footings.external, footings.internal]) {
    near(footing.y.bottom.moment, netPressure * pads[0].L * wing ** 2 / 2);
  }
  const actions = analysis.ultimate.beam;
  near(actions.left.M, actions.right.M);
  near(actions.left.V, loads.beam.w * beam.L / 2);
  near(actions.right.V, -actions.left.V);
  near(analysis.ultimate.pads[0].qMax, grossPressure);
});

test('sample top steel equilibrates the BS rectangular compression block at the design moment', () => {
  const { inputs, beam } = setup();
  const tension = 0.87 * inputs.fy * beam.top.requiredArea;
  const blockDepth = tension / (0.45 * inputs.fcu * inputs.b);
  near(tension * (beam.d - blockDepth / 2) / 1e6, Math.abs(beam.top.signedMoment));
  near(beam.top.providedArea, 3 * Math.PI * inputs.bar ** 2 / 4);
  near(beam.shear.stress, Math.abs(beam.demands.maxShear.value) * 1000 / (inputs.b * beam.d));
});
