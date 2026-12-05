import { DEFAULT_INPUTS, INPUT_GROUPS, analyze } from './analysis.mjs';
import { designBeam } from './beam-design.mjs';
import { designFootings } from './footing-design.mjs';
import { planDrawing, sectionDrawing, actionDrawing, crossSectionDrawing, number } from './drawings.mjs';
import { references, assumptions, projectChecks } from './method.mjs';

const pages = [
  ['inputs', 'Model inputs', 'Foundation model'],
  ['bearing', 'Loads & bearing', 'Loads and bearing'],
  ['beam', 'Strap beam', 'Strap beam design'],
  ['footings', 'Footing design', 'Footing design'],
  ['drawings', 'Drawings & detailing', 'Drawings and detailing'],
  ['summary', 'Design summary', 'Design summary'],
  ['references', 'Design basis', 'Assumptions and references']
];

const inputTabs = [
  ['geometry', 'Geometry', INPUT_GROUPS.slice(0, 3)],
  ['loads', 'Loads', INPUT_GROUPS.slice(3, 5)],
  ['materials', 'Materials', INPUT_GROUPS.slice(5, 6)],
  ['soil', 'Soil', INPUT_GROUPS.slice(6)]
];
const drawingTabs = [['plan', 'Plan'], ['section', 'Section'], ['moment', 'Moment'], ['shear', 'Shear']];
const storageKey = 'strap-footing-bs8110-v1';
const inputFields = INPUT_GROUPS.flatMap(group => group.fields);
const digits = value => Number.isInteger(value) ? 0 : 2;
const fmt = (value, dp = digits(value)) => number(value, dp);
const value = (n, unit = '', dp = digits(n)) => `${number(n, dp)}${Number.isFinite(n) && unit ? ` ${unit}` : ''}`;
const element = id => document.getElementById(id);
const html = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

function restoreInputs() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return Object.fromEntries(inputFields.map(({ key }) => [key, Object.hasOwn(saved ?? {}, key) ? saved[key] : DEFAULT_INPUTS[key]]));
  } catch {
    return { ...DEFAULT_INPUTS };
  }
}

function saveInputs() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(inputs));
  } catch {
    // The current session still works when a browser blocks local storage.
  }
}

let inputs = restoreInputs();
let route = 'inputs';
let inputTab = 'geometry';
let drawingTab = 'plan';
let selectedCase = 'U1';
let model;

function calculate() {
  const analysis = analyze(inputs);
  if (!analysis.valid) return { analysis, checks: [], outcome: ['FAIL', 'MODEL INVALID'] };
  const beam = designBeam(analysis.input, analysis);
  const footings = designFootings(analysis.input, analysis);
  const bearing = analysis.bearing.pads.flatMap((pressure, i) => {
    const pad = analysis.geometry.pads[i];
    return [
      { label: `${pad.name} bearing`, status: pressure.status, detail: `${value(pressure.utilization * 100, '%', 1)} of allowable in ${pressure.caseId}.` },
      { label: `${pad.name} full contact`, status: pressure.contactStatus, detail: `Service contact case ${pressure.contactCaseId}. A detached area has qmin = 0.` }
    ];
  });
  const checks = [...bearing, ...beam.checks, ...footings.checks, ...projectChecks];
  const outcome = checks.some(check => check.status === 'FAIL') ? ['FAIL', 'DESIGN FAIL']
    : checks.some(check => ['REVIEW', 'WARNING'].includes(check.status)) ? ['REVIEW', 'DESIGN REVIEW REQUIRED'] : ['PASS', 'DESIGN PASS'];
  return { analysis, beam, footings, checks, outcome };
}

function status(type, label = type, major = false) {
  return `<span class="status ${html(String(type).toLowerCase())}${major ? ' major' : ''}">${html(label)}</span>`;
}

function card(title, body, sub = '', extra = '') {
  return `<section class="card"><header class="card-header"><div><h2>${html(title)}</h2>${sub ? `<p>${html(sub)}</p>` : ''}</div>${extra}</header>${body}</section>`;
}

function table(headers, rows) {
  return `<div class="table-wrap"><table><thead><tr>${headers.map(item => `<th scope="col">${html(item)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr><th scope="row">${html(row[0])}</th>${row.slice(1).map(item => {
    const cell = item && typeof item === 'object' ? item : { value: item };
    return `<td${cell.kind ? ` class="${cell.kind}"` : ''}>${cell.markup ?? html(cell.value ?? '—')}</td>`;
  }).join('')}</tr>`).join('')}</tbody></table></div>`;
}

const n = (v, dp = digits(v)) => ({ value: fmt(v, dp), kind: 'number' });
const badge = (type, label) => ({ markup: status(type, label) });

function traceRows(rows) {
  return table(['Parameter', 'Formula / method', 'Result', 'Unit', 'Reference'], rows.map(row => {
    const result = row.result ?? row.value;
    return [row.parameter ?? row.label, { value: row.formula, kind: 'formula' },
      typeof result === 'number' ? n(result, Number.isInteger(result) ? 0 : 3) : result, row.unit, row.reference];
  }));
}

function trace(title, rows, print = false) {
  if (!Array.isArray(rows) || !rows.length) return '';
  if (print) return card(title, traceRows(rows));
  return `<details class="card trace"><summary>${html(title)}</summary>${traceRows(rows)}</details>`;
}

function checkList(checks) {
  const order = { FAIL: 0, WARNING: 1, REVIEW: 1, PASS: 2, 'N/A': 3 };
  const sorted = [...checks].sort((a, b) => order[a.status] - order[b.status]);
  return `<ul class="status-list">${sorted.map(check => `<li><strong>${html(check.label)}</strong>${status(check.status)}${check.detail ? `<p>${html(check.detail)}</p>` : ''}</li>`).join('')}</ul>`;
}

function quick(items) {
  return `<div class="quick-items">${items.map(([label, result]) => `<div class="quick-item"><span>${html(label)}</span><strong>${html(result ?? '—')}</strong></div>`).join('')}</div>`;
}

function cases() {
  return model.analysis.valid ? [...model.analysis.serviceCases, ...model.analysis.ultimateCases] : [];
}

function currentCase() {
  return cases().find(item => item.id === selectedCase) ?? model.analysis.ultimate;
}

function caseControl() {
  return `<select class="selector" id="active-case" aria-label="Load case">${cases().map(item => `<option value="${item.id}"${item.id === selectedCase ? ' selected' : ''}>${item.id} · ${html(item.label)}</option>`).join('')}</select>`;
}

function envelopeActions() {
  const all = model.analysis.ultimateCases;
  const min = all.reduce((a, b) => a.beam.negative.M < b.beam.negative.M ? a : b);
  const max = all.reduce((a, b) => a.beam.positive.M > b.beam.positive.M ? a : b);
  const shear = all.reduce((a, b) => Math.abs(a.beam.maxShear.V) >= Math.abs(b.beam.maxShear.V) ? a : b);
  return {
    hogging: min.beam.negative, hoggingCase: min.id,
    sagging: max.beam.positive, saggingCase: max.id,
    shear: shear.beam.maxShear, shearCase: shear.id,
  };
}

function metrics() {
  if (!model.analysis.valid) return '';
  const { analysis } = model;
  const actions = envelopeActions();
  const cards = [
    ['External service pressure', analysis.bearing.pads[0].qMax, 'kN/m²', `${analysis.bearing.pads[0].caseId} · ${analysis.bearing.basis} peak`],
    ['Internal service pressure', analysis.bearing.pads[1].qMax, 'kN/m²', `${analysis.bearing.pads[1].caseId} · ${analysis.bearing.basis} peak`],
    ['Peak hogging moment', actions.hogging.M, 'kN·m', `${actions.hoggingCase} · ULS envelope`],
    ['Peak shear magnitude', Math.abs(actions.shear.V), 'kN', `${actions.shearCase} · ULS envelope`],
  ];
  return `<div class="metrics" aria-label="Design results">${cards.map(([label, result, unit, extra]) => `<div class="metric"><span>${label}</span><strong>${fmt(result, 1)}</strong><small>${unit}</small><small class="metric-extra">${html(extra)}</small></div>`).join('')}</div>`;
}

function tabs(items, active, attribute, label) {
  return `<div class="tabs" aria-label="${label}">${items.map(([key, text]) => `<button type="button" class="tab" ${attribute}="${key}" aria-pressed="${key === active}">${text}</button>`).join('')}</div>`;
}

const datalists = {
  fcu: [25, 30, 35, 40, 50], bar: [12, 16, 20, 25, 32], link: [8, 10, 12, 16],
  footBar: [10, 12, 16, 20, 25, 32], fy: [250, 460, 500], fyv: [250, 460, 500]
};

function field({ key, label, unit, min, max, options, help }) {
  const id = `input-${key}`;
  const helpMarkup = help ? `<span id="${id}-help" class="field-help">${html(help)}</span>` : '';
  const description = help ? ` aria-describedby="${id}-help"` : '';
  const optionList = options
    ? `<select id="${id}" data-input="${key}"${description}>${options.map(option => `<option value="${html(option.value)}"${String(option.value) === String(inputs[key]) ? ' selected' : ''}>${html(option.label)}</option>`).join('')}</select>`
    : `<input type="number" id="${id}" data-input="${key}" value="${html(inputs[key])}" min="${min}" max="${max}" step="any" inputmode="decimal"${key === 'groundwater' ? ' placeholder="Optional"' : ' required'}${description}${datalists[key] ? ` list="${id}-values"` : ''}>`;
  return `<label class="field${options ? ' wide' : ''}" for="${id}"><span>${html(label)}</span>
    <span class="control">${optionList}${unit && unit !== '—' ? `<span class="unit">${html(unit)}</span>` : ''}</span>${helpMarkup}</label>
    ${datalists[key] ? `<datalist id="${id}-values">${datalists[key].map(item => `<option value="${item}"></option>`).join('')}</datalist>` : ''}`;
}

function activeField({ key }) {
  return key === 'qa' ? inputs.bearingMode === 'allowable'
    : ['qult', 'fs'].includes(key) ? inputs.bearingMode === 'ultimate'
    : true;
}

function inputPanel() {
  const [, , groups] = inputTabs.find(([key]) => key === inputTab);
  return `<section class="card input-panel"><header class="card-header"><h2>Design inputs</h2></header>
    <div id="input-panel-tabs" class="input-tabs">${tabs(inputTabs, inputTab, 'data-input-tab', 'Input category')}</div>
    <form class="input-form" novalidate>${groups.map((group, i) => `<details class="form-group"${i === 0 || inputTab !== 'geometry' ? ' open' : ''}>
      <summary>${html(group.label.replace('Exterior', 'External').replace('Interior', 'Internal'))}</summary>
      <div class="field-grid">${group.fields.filter(activeField).map(field).join('')}</div>
    </details>`).join('')}</form><div class="derived" id="derived"></div></section>`;
}

function drawing(type, activeCase = currentCase()) {
  const { analysis, beam, footings } = model;
  if (!analysis.valid) return '<p class="empty">Fix the model inputs to regenerate the drawing.</p>';
  const results = {
    plan: () => [planDrawing(analysis.geometry), '<div class="legend"><span><i class="swatch"></i>Footing</span><span><i class="swatch strap"></i>Strap beam</span><span><i class="swatch column"></i>Column</span></div>', 'Plan geometry to scale. Dimensions in metres unless marked mm.'],
    section: () => [sectionDrawing(analysis, beam, footings, activeCase), '', `${activeCase.id} · Gross soil reaction shown. Vertical scale may differ from horizontal. Reinforcement is schematic.`],
    moment: () => [actionDrawing(activeCase.beam, 'moment'), '<div class="legend"><span><i class="swatch positive"></i>Sagging (+)</span><span><i class="swatch negative"></i>Hogging (−)</span></div>', `${activeCase.id} · Diagram between facing pad edges. Design uses the ULS envelope.`],
    shear: () => [actionDrawing(activeCase.beam, 'shear'), '', `${activeCase.id} · Sign is the upward-force sum to the left of the cut.`],
    cross: () => [crossSectionDrawing(analysis.input, beam), '', 'Typical section. Confirm the bar fit and specified clear cover before detailing.']
  };
  const [image, legend, note] = results[type]();
  return `<div class="figure">${image}</div><div class="drawing-caption">${legend}<p class="figure-foot">${html(note)}</p></div>`;
}

function preview() {
  return card('Model drawing', drawing(drawingTab), '', tabs(drawingTabs, drawingTab, 'data-drawing-tab', 'Drawing view'));
}

function updateInputResults() {
  element('input-metrics').innerHTML = model.analysis.valid ? card('Governing actions', metrics()) : '';
  element('input-preview').innerHTML = preview();
  const { analysis, beam } = model;
  element('derived').innerHTML = analysis.valid
    ? `Clear column span <strong>${value(analysis.geometry.clearColumnSpan, 'm', 2)}</strong> · Clear pad gap <strong>${value(analysis.geometry.beam.L, 'm', 2)}</strong>`
    : 'Resolve the input errors to calculate the clear spans.';
  element('input-schedule').innerHTML = analysis.valid && beam.top
    ? card('Strap reinforcement', quick([['Top', beam.top.text], ['Bottom', beam.bottom.text], ['Links', beam.shear.text]]),
      'Governing ULS patterns', '<a href="#drawings">View detailing</a>') : '';
  for (const control of document.querySelectorAll('[data-input]')) {
    const invalid = control.tagName === 'INPUT' && !control.validity.valid;
    control.setAttribute('aria-invalid', String(invalid));
  }
}

function inputPage() {
  return `<div class="workspace"><div class="stack"><div id="input-preview"></div><div id="input-metrics"></div><div id="input-schedule"></div></div>${inputPanel()}</div>`;
}

function loadsTable(activeCase) {
  const loads = activeCase.loads;
  const rows = [
    ['Characteristic permanent action', n(loads.columns[0].characteristicPermanent), n(loads.columns[1].characteristicPermanent), 'Gk + other Gk'],
    ['Characteristic imposed action', n(loads.columns[0].characteristicImposed), n(loads.columns[1].characteristicImposed), 'Qk + other Qk'],
    ['Factored column permanent', n(loads.columns[0].permanent), n(loads.columns[1].permanent), `γG = ${loads.factors.permanent}`],
    ['Factored column imposed', n(loads.columns[0].imposed), n(loads.columns[1].imposed), `γQ ext/int = ${loads.factors.columnImposed.join(' / ')}`],
    ['Column total', n(loads.columns[0].total), n(loads.columns[1].total), 'γG Gk + γQ Qk'],
    ['Footing self-weight', n(loads.footings[0].concrete), n(loads.footings[1].concrete), 'γG × B × L × h × γconcrete'],
    ['Cover-soil weight', n(loads.footings[0].overburden), n(loads.footings[1].overburden), 'γG × cover volume × γsoil'],
  ];
  const padRows = rows.map(([label, external, internal, method]) => [label, external, internal, '—', method]);
  return table(['Action', 'External (kN)', 'Internal (kN)', 'System (kN)', 'Calculation'], [
    ...padRows,
    ['Clear strap load', '—', '—', n(loads.beam.total, 2), `γG × b × h × γconcrete × Lgap · ${value(loads.beam.w, 'kN/m', 2)}`],
    ['Total vertical load', '—', '—', n(loads.total, 2), 'Column actions + concrete weights + soil cover']
  ]);
}

function padTable(activeCase) {
  const { analysis } = model;
  const [a, b] = activeCase.pads;
  const [g1, g2] = analysis.geometry.pads;
  return table(['Parameter', 'External', 'Internal', 'Unit / method'], [
    ['Pad area', n(g1.area, 3), n(g2.area, 3), 'm² · B × L'],
    ['Column load', n(a.columnLoad), n(b.columnLoad), 'kN · active load combination'],
    ['Footing self-weight', n(a.footingLoad, 2), n(b.footingLoad, 2), 'kN · B × L × h × γconcrete × γG'],
    ['Soil cover', n(a.overburdenLoad, 2), n(b.overburdenLoad, 2), 'kN · cover volume × γsoil × γG'],
    ['Strap action on pad, downward +', n(a.strapAction, 2), n(b.strapAction, 2), 'kN · R − column − pad/cover weights'],
    ['Total load / soil reaction R', n(a.reaction, 2), n(b.reaction, 2), 'kN · B ∫q dx'],
    ['Soil moment at pad centre', n(a.centredMoment, 2), n(b.centredMoment, 2), 'kN·m · R × e'],
    ['Resultant x from exterior edge', n(a.resultantX, 3), n(b.resultantX, 3), 'm · B ∫xq dx / R'],
    ['Eccentricity, e', n(a.eccentricity, 3), n(b.eccentricity, 3), 'm · xR − xcentroid'],
    ['Compression contact length', n(a.contactLength, 3), n(b.contactLength, 3), 'm · length over which q > 0'],
    ['Effective bearing area', n(a.effectiveArea, 3), n(b.effectiveArea, 3), 'm² · B × (L − 2|e|)'],
    ['Gross peak / minimum contact pressure', `${fmt(a.qMax, 2)} / ${fmt(a.qMin, 2)}`, `${fmt(b.qMax, 2)} / ${fmt(b.qMin, 2)}`, 'kN/m² · compression-only profile'],
    ['Gross effective-area pressure', n(a.qEffective, 2), n(b.qEffective, 2), 'kN/m² · R / Aeff']
  ]);
}

function bearingCard() {
  const { bearing } = model.analysis;
  const [a, b] = bearing.pads;
  return card('Service bearing envelope', table(['Check', 'External', 'Internal'], [
    ['Governing service pattern', a.caseId, b.caseId],
    ['Allowable pressure, qₐ', value(bearing.qa, 'kN/m²', 2), value(bearing.qa, 'kN/m²', 2)],
    ['Peak pressure on selected basis', value(a.qMax, 'kN/m²', 2), value(b.qMax, 'kN/m²', 2)],
    ['Minimum actual contact pressure in governing bearing case', value(a.qMin, 'kN/m²', 2), value(b.qMin, 'kN/m²', 2)],
    ['Effective-area pressure on selected basis', value(a.qEffective, 'kN/m²', 2), value(b.qEffective, 'kN/m²', 2)],
    ['Applied surcharge deduction', value(a.surcharge, 'kN/m²', 2), value(b.surcharge, 'kN/m²', 2)],
    ['Bearing utilization', value(a.utilization * 100, '%', 1), value(b.utilization * 100, '%', 1)],
    ['Pressure checks', badge(a.status), badge(b.status)],
    ['Full contact across service patterns', badge(a.contactStatus, `${a.contactStatus} · ${a.contactCaseId}`), badge(b.contactStatus, `${b.contactStatus} · ${b.contactCaseId}`)]
  ]), `${bearing.basis === 'net' ? 'Net' : 'Gross'} allowable pressure · ${bearing.mode === 'ultimate' ? 'qᵤₗₜ / FS' : 'direct input'}`);
}

function bearingPage() {
  const active = currentCase();
  return `<div class="stack">
    ${bearingCard()}
    ${card('Load take-down', loadsTable(active), `${active.id} · ${active.label}`, caseControl())}
    ${card('Independent footing actions', padTable(active), `Global force residual ${value(active.equilibrium.vertical, 'kN', 4)} · moment residual ${value(active.equilibrium.moment, 'kN·m', 4)}`)}
    ${card('Pressure and load path', drawing('section', active))}
    ${trace('Soil contact · calculation trail', contactTrace(active))}
  </div>`;
}

function contactTrace(activeCase) {
  const { loads, equilibrium, pads } = activeCase;
  return [
    { parameter: 'Applied vertical load', formula: 'Σ(column + pad + cover-soil loads) + wLgap', result: loads.total, unit: 'kN', reference: 'BS 8110-1 Table 2.1' },
    { parameter: 'Applied resultant position', formula: 'Σ(P × x) / ΣP, measured from the external pad edge', result: loads.resultantX, unit: 'm', reference: 'Global statics' },
    { parameter: 'Gross pressure profile', formula: 'qᵢ(x) = kᵢ × max(0, a + θx); solve a and θ from global force and moment balance', result: 'Piecewise linear', unit: 'kN/m²', reference: 'Compression-only Winkler model' },
    ...pads.flatMap((pad, index) => {
      const name = index === 0 ? 'External pad' : 'Internal pad';
      return [
        { parameter: `${name} loaded length`, formula: 'Integrate only over the portion where q > 0', result: pad.contactLength, unit: 'm', reference: 'Compression-only Winkler model' },
        { parameter: `${name} effective length`, formula: 'L − 2|xR − xpad|', result: pad.effectiveLength, unit: 'm', reference: 'FHWA GEC 6 §6.4.1' }
      ];
    }),
    { parameter: 'Vertical residual', formula: 'ΣR − ΣP', result: equilibrium.vertical, unit: 'kN', reference: 'Global statics' },
    { parameter: 'Moment residual', formula: 'Σ(R × xR) − Σ(P × x)', result: equilibrium.moment, unit: 'kN·m', reference: 'Global statics' }
  ];
}

function diagramEnvelopeRows() {
  const { analysis } = model;
  return analysis.ultimateCases.map(({ id, beam }) => [
    id, n(beam.positive.M, 2), n(beam.negative.M, 2), n(beam.left.V, 2), n(beam.right.V, 2),
    n(Math.abs(beam.maxShear.V), 2), n(beam.axial, 2)
  ]);
}

function beamPage(print = false) {
  const active = print ? model.analysis.ultimate : currentCase();
  const { beam } = model;
  return `<div class="stack">
    ${card('Strap action envelope', table(['Pattern', 'M+ (kN·m)', 'M− (kN·m)', 'V ext. (kN)', 'V int. (kN)', '|V|max (kN)', 'Axial (kN)'], diagramEnvelopeRows()),
      'Exact ULS span extrema and signed face shears')}
    ${print ? '' : card('Bending moment', drawing('moment', active), 'Sagging positive · pad faces shown', caseControl())}
    ${print ? '' : card('Shear force', drawing('shear', active))}
    ${beam.top ? card('Reinforcement schedule', quick([['Top', beam.top.text], ['Bottom', beam.bottom.text], ['Links', beam.shear.text]])) : ''}
    ${card('Strap checks', checkList(beam.checks))}
    ${trace('Strap beam analysis · calculation trail', [
      { parameter: 'Left face shear', formula: 'Rext − Pext − Wpad,ext − Wsoil,ext', result: active.beam.left.V, unit: 'kN', reference: 'Left free body' },
      { parameter: 'Left face bending', formula: 'Rext(xL − xR) − Pext(xL − xcol) − Wext(xL − xpad)', result: active.beam.left.M, unit: 'kN·m', reference: 'Left free body' },
      { parameter: 'Right face shear', formula: 'VL − wLgap', result: active.beam.right.V, unit: 'kN', reference: 'Clear strap free body' },
      { parameter: 'Right face bending', formula: 'ML + VLLgap − wLgap²/2', result: active.beam.right.M, unit: 'kN·m', reference: 'Clear strap free body' },
      { parameter: 'Candidate maximum moment location', formula: 'Local x = VL / w if within the span; otherwise use face actions', result: active.beam.left.V / active.beam.w, unit: 'm', reference: 'dM/dx = V' },
      { parameter: 'Sagging maximum location', formula: 'Local x = x(M+) − xleft face', result: active.beam.positive.x == null ? null : active.beam.positive.x - active.beam.x0, unit: 'm', reference: 'Clear strap free body' },
      { parameter: 'Hogging maximum location', formula: 'Local x = x(M−) − xleft face', result: active.beam.negative.x == null ? null : active.beam.negative.x - active.beam.x0, unit: 'm', reference: 'Clear strap free body' }
    ], print)}
    ${trace('Top flexure · calculation trail', beam.top?.trace, print)}
    ${trace('Bottom flexure · calculation trail', beam.bottom?.trace, print)}
    ${trace('Shear and links · calculation trail', beam.shear?.trace, print)}
    ${trace('Anchorage · calculation trail', beam.anchorage?.trace, print)}
  </div>`;
}

function padDesignCard(pad, label, print) {
  if (!pad) return '';
  const designRows = [];
  for (const [axis, direction] of [['X', pad.x], ['Y', pad.y]]) {
    if (!direction) continue;
    for (const [face, design] of [['bottom', direction.bottom], ['top', direction.top]]) {
      if (!design) continue;
      designRows.push([`${axis} ${face}`, design.text, value(design.requiredAs, 'mm²', 0), value(design.providedAs, 'mm²', 0),
        design.status ? badge(design.status) : '—']);
    }
    if (direction.oneWay) {
      const shear = direction.oneWay;
      designRows.push([`${axis} one-way shear`, shear.critical ?? 'At d from column face', value(shear.stress, 'N/mm²', 3),
        value(shear.capacity, 'N/mm²', 3), badge(shear.status)]);
    }
  }
  if (pad.punching) {
    const punch = pad.punching;
    designRows.push(['Punching shear', `Perimeter ${value(punch.perimeter, 'mm', 0)}`, value(punch.stress, 'N/mm²', 3),
      value(punch.capacity, 'N/mm²', 3), badge(punch.status)]);
  }
  return `<div class="stack">
    ${card(label, table(['Check / direction', 'Detail', 'Demand', 'Provided / limit', 'Result'], designRows),
      'X along the strap · Y transverse')}
    ${card(`${label} checks`, checkList(pad.checks ?? []))}
    ${trace(`${label} · calculation trail`, pad.trace, print)}
  </div>`;
}

function foundationsPage(print = false) {
  const { footings } = model;
  return `<div class="stack">${padDesignCard(footings.external, 'External footing', print)}${padDesignCard(footings.internal, 'Internal footing', print)}</div>`;
}

function drawingPage(print = false) {
  const { analysis, beam, footings } = model;
  return `<div class="stack">
    ${card('Foundation plan', drawing('plan'))}
    ${card('Longitudinal reinforcement', drawing('section', print ? analysis.ultimate : currentCase()), 'Development lengths measured beyond the facing pad edges', print ? '' : caseControl())}
    ${card('Strap cross-section', drawing('cross'))}
    ${card('Reinforcement detailing', table(['Item', 'Arrangement'], [
      ['Strap section', `${fmt(analysis.input.b, 0)} × ${fmt(analysis.input.h, 0)} mm`],
      ['Cover to links', value(analysis.input.cover, 'mm', 0)],
      ['Top steel', beam.top?.text],
      ['Bottom steel', beam.bottom?.text],
      ['Links', beam.shear?.text],
      ['Straight anchorage required', value(beam.anchorage?.requiredLength, 'mm', 0)],
      ['Straight anchorage available, external / internal', `${value(beam.anchorage?.leftAvailable, 'mm', 0)} / ${value(beam.anchorage?.rightAvailable, 'mm', 0)}`],
      ['External footing, bottom X / Y', `${footings.external?.x?.bottom?.text ?? '—'} / ${footings.external?.y?.bottom?.text ?? '—'}`],
      ['External footing, top X / Y', `${footings.external?.x?.top?.text ?? '—'} / ${footings.external?.y?.top?.text ?? '—'}`],
      ['Internal footing, bottom X / Y', `${footings.internal?.x?.bottom?.text ?? '—'} / ${footings.internal?.y?.bottom?.text ?? '—'}`],
      ['Internal footing, top X / Y', `${footings.internal?.x?.top?.text ?? '—'} / ${footings.internal?.y?.top?.text ?? '—'}`]
    ]), 'Full-length layout shown. Check local interfaces and develop all required bars before curtailment.')}
  </div>`;
}

function summaryPage(print = false) {
  const { analysis, beam, checks, outcome } = model;
  const actions = envelopeActions();
  const { input, geometry } = analysis;
  const [outer, inner] = geometry.pads;
  return `<div class="stack">${metrics()}
    ${card('Design schedule', table(['Parameter', 'Current result'], [
      ['Status', badge(...outcome)],
      ['Strap width × depth', `${fmt(input.b, 0)} × ${fmt(input.h, 0)} mm`],
      ['Column centre spacing / pad gap', `${value(geometry.columnSpan, 'm', 2)} / ${value(geometry.beam.L, 'm', 2)}`],
      ['External L × B × h', `${fmt(outer.L, 2)} × ${fmt(outer.B, 2)} × ${fmt(outer.h, 2)} m`],
      ['Internal L × B × h', `${fmt(inner.L, 2)} × ${fmt(inner.B, 2)} × ${fmt(inner.h, 2)} m`],
      ['Concrete / main steel / link steel', `${fmt(input.fcu, 0)} / ${fmt(input.fy, 0)} / ${fmt(input.fyv, 0)} N/mm²`],
      ['Allowable soil pressure', `${value(analysis.bearing.qa, 'kN/m²', 2)} · ${analysis.bearing.basis}`],
      ['M+ / M−', `${value(actions.sagging.M, 'kN·m', 2)} / ${value(actions.hogging.M, 'kN·m', 2)}`],
      ['Maximum shear magnitude', `${value(Math.abs(actions.shear.V), 'kN', 2)} · ${actions.shearCase}`],
      ['Top / bottom', `${beam.top?.text ?? '—'} / ${beam.bottom?.text ?? '—'}`],
      ['Links', beam.shear?.text]
    ]))}
    ${print
      ? card('Outstanding checks', checkList(checks.filter(check => ['FAIL', 'WARNING', 'REVIEW'].includes(check.status))))
      : `<div id="summary-checks" tabindex="-1">${card('Automatic and project checks', checkList(checks))}</div>`}
  </div>`;
}

function referencePage() {
  return `<div class="stack">${card('Engineering assumptions', table(['Item', 'Adopted method'], assumptions))}
    ${card('Reference clauses', table(['Design component', 'Standard provision', 'Application'], references.map(([label, clause, application, url]) =>
      [label, { markup: `<a href="${html(url)}" target="_blank" rel="noopener noreferrer">${html(clause)}</a>` }, application])))}</div>`;
}

function navigation() {
  element('navigation').innerHTML = pages.map(([key, label]) => `<a class="nav-link" href="#${key}"${key === route ? ' aria-current="page"' : ''}>${label}</a>`).join('');
}

function updateStatus() {
  const { analysis, outcome } = model;
  const failed = model.checks.filter(c => c.status === 'FAIL').length;
  const review = model.checks.filter(c => ['REVIEW', 'WARNING'].includes(c.status)).length;
  const label = !analysis.valid ? 'Invalid model inputs' : failed ? `${failed} failed check${failed === 1 ? '' : 's'}` : review ? `${review} items for review` : 'Design checks pass';
  element('design-status').innerHTML = `<a class="check-link" href="#${analysis.valid ? 'summary/checks' : 'inputs'}">${status(outcome[0], label, true)}</a>`;
  element('model-spec').textContent = analysis.valid
    ? `${fmt(analysis.input.span, 2)} m column centres   ·   ${fmt(analysis.input.b)} × ${fmt(analysis.input.h)} mm strap   ·   fcu ${fmt(analysis.input.fcu)} N/mm²`
    : 'Check the dimensions and material properties.';
  const notes = analysis.valid ? analysis.warnings : analysis.errors;
  element('model-notices').innerHTML = notes.length
    ? `<div class="notice${analysis.valid ? '' : ' fail'}" role="status"><strong>${analysis.valid ? 'Model warnings' : 'Resolve these input errors'}</strong><ul>${notes.map(item => `<li>${html(item)}</li>`).join('')}</ul></div>`
    : '';
}

function showPage() {
  const page = pages.find(([key]) => key === route);
  const [, , heading] = page;
  element('heading').textContent = heading;
  navigation();
  updateStatus();
  const renders = { inputs: inputPage, bearing: bearingPage, beam: beamPage, footings: foundationsPage,
    drawings: drawingPage, summary: summaryPage, references: referencePage };
  element('content').innerHTML = model.analysis.valid || ['inputs', 'references'].includes(route)
    ? renders[route]() : card('Results unavailable', '<p class="empty"><a href="#inputs">Correct the model inputs</a> to regenerate results.</p>');
  if (route === 'inputs') updateInputResults();
}

function recalculate() {
  model = calculate();
  updateStatus();
  if (route === 'inputs') updateInputResults();
  else showPage();
}

function setRoute(scroll = false) {
  const [requested, section] = location.hash.slice(1).split('/');
  route = pages.some(([key]) => key === requested) ? requested : 'inputs';
  if (route === 'bearing') selectedCase = 'S1';
  if (['beam', 'drawings'].includes(route)) selectedCase = 'U1';
  showPage();
  if (route === 'summary' && section === 'checks' && element('summary-checks')) {
    element('summary-checks').focus({ preventScroll: true });
    element('summary-checks').scrollIntoView({ block: 'start' });
  } else if (scroll) window.scrollTo(0, 0);
}

function buildPrintReport() {
  const { analysis } = model;
  if (!analysis.valid) {
    element('print-report').innerHTML = '<h1>Strap footing design</h1><p>Resolve the input errors before generating the calculation report.</p>';
    return;
  }
  const inputRows = INPUT_GROUPS.flatMap(group => group.fields.filter(activeField).map(({ key, label, unit, options }) => [
    group.label, label, options?.find(item => item.value === analysis.input[key])?.label ?? analysis.input[key] ?? 'Unspecified', unit ?? ''
  ]));
  element('print-report').innerHTML = `<header><p class="eyebrow">BS 8110-1:1997 · DESIGN CALCULATION REPORT</p>
    <h1>Strap footing design</h1><p>Two reinforced-concrete pads connected by a monolithic unsupported strap</p></header>
    ${summaryPage(true)}${card('Model inputs', table(['Component', 'Input', 'Value', 'Unit'], inputRows))}
    ${bearingCard()}${card('Service load take-down', loadsTable(analysis.service))}
    ${card('Ultimate load take-down', loadsTable(analysis.ultimate))}
    ${card('Service footing actions', padTable(analysis.service))}
    ${card('Ultimate footing actions', padTable(analysis.ultimate))}
    ${trace('Service soil contact · calculation trail', contactTrace(analysis.service), true)}
    ${trace('Ultimate soil contact · calculation trail', contactTrace(analysis.ultimate), true)}
    ${card('Bending moment diagram', drawing('moment', analysis.ultimate))}
    ${card('Shear force diagram', drawing('shear', analysis.ultimate))}
    ${beamPage(true)}${foundationsPage(true)}${drawingPage(true)}${referencePage()}`;
}

element('content').addEventListener('input', event => {
  const control = event.target.closest('input[data-input]');
  if (!control) return;
  inputs[control.dataset.input] = control.value === '' ? null : control.valueAsNumber;
  saveInputs();
  recalculate();
});

element('content').addEventListener('change', event => {
  const control = event.target;
  if (control.matches('select[data-input]')) {
    inputs[control.dataset.input] = control.value;
    saveInputs();
    if (control.dataset.input === 'bearingMode') {
      const input = control.id;
      model = calculate();
      showPage();
      element(input)?.focus();
    } else recalculate();
  }
  if (control.id === 'active-case') {
    selectedCase = control.value;
    showPage();
    element('active-case')?.focus({ preventScroll: true });
  }
});

element('content').addEventListener('submit', event => event.preventDefault());
element('content').addEventListener('click', event => {
  const input = event.target.closest('[data-input-tab]');
  const drawing = event.target.closest('[data-drawing-tab]');
  if (input) {
    inputTab = input.dataset.inputTab;
    const panel = element('content').querySelector('.input-panel');
    panel.outerHTML = inputPanel();
    updateInputResults();
    element('content').querySelector(`[data-input-tab="${inputTab}"]`).focus({ preventScroll: true });
  }
  if (drawing) {
    drawingTab = drawing.dataset.drawingTab;
    element('input-preview').innerHTML = preview();
    element('content').querySelector(`[data-drawing-tab="${drawingTab}"]`).focus({ preventScroll: true });
  }
});

element('sample-button').addEventListener('click', () => {
  const edited = inputFields.some(({ key }) => inputs[key] !== DEFAULT_INPUTS[key]);
  if (edited && !window.confirm('Replace the current inputs with the sample design?')) return;
  inputs = { ...DEFAULT_INPUTS };
  saveInputs();
  model = calculate();
  inputTab = 'geometry';
  drawingTab = 'plan';
  setRoute();
});

element('print-button').addEventListener('click', () => {
  if (!model.analysis.valid) {
    location.hash = 'inputs';
    element('model-notices').scrollIntoView({ block: 'center' });
    return;
  }
  buildPrintReport();
  document.body.classList.add('report-open');
  element('close-report').focus();
  window.scrollTo(0, 0);
});
element('close-report').addEventListener('click', () => {
  document.body.classList.remove('report-open');
  element('print-button').focus();
});
element('confirm-print').addEventListener('click', () => window.print());
window.addEventListener('beforeprint', buildPrintReport);
window.addEventListener('hashchange', () => {
  if (location.hash !== '#main-content') setRoute(true);
});
model = calculate();
setRoute();
