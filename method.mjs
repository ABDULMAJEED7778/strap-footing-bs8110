const bsi = 'https://knowledge.bsigroup.com/products/structural-use-of-concrete-code-of-practice-for-design-and-construction';
const code = 'https://regbar.com/pt/wp-content/uploads/2019/09/BS-8110-1-1997.pdf';
const fhwa = 'https://highways.dot.gov/sites/fhwa.dot.gov/files/FHWA-SA-02-054.pdf';

export const references = [
  ['Design basis', 'BS 8110-1:1997, amendments 1–4', 'Reinforced-concrete provisions used by this app. The BSI catalogue lists Part 1 as withdrawn.', bsi],
  ['Gravity combinations', '§2.4.3.1, Table 2.1', 'Characteristic loads for SLS. ULS uses 1.4 for adverse permanent actions and 1.6 for adverse imposed actions. Beneficial factors and other actions require project review.', code + '#page=17'],
  ['Materials and cover', '§2.4.4, Table 2.2 and §3.3.1', 'Final amended reinforcement partial factor 1.15. Specified cover still needs project exposure, fire and execution review.', code + '#page=29'],
  ['Strap flexure', '§3.4.4.4, Figure 3.2', 'Rectangular section stress-block method, K and z, and singly reinforced limit.', code + '#page=34'],
  ['Strap shear', '§3.4.5, Tables 3.7–3.8', 'Design shear stress, concrete resistance, maximum stress, link area and maximum spacing.', code + '#page=36'],
  ['Pad strength', '§3.11.2–3.11.3', 'Ultimate contact pressures, critical section at the support face, one-way and local punching shear.', code + '#page=88'],
  ['Punching rules', '§3.7.6–3.7.7, Figure 3.19', 'Effective shear, column-face upper limit and reduced perimeters near free edges.', code + '#page=67'],
  ['Minimum and maximum steel', '§3.12.5–3.12.6, Table 3.25', 'Member-type minimum steel and maximum beam reinforcement limits.', code + '#page=94'],
  ['Anchorage and continuity', '§3.12.8, Eq. 49, Tables 3.26–3.27', 'Ultimate bond stress and straight anchorage lengths. Continuity details use the full calculated demand.', code + '#page=96'],
  ['Bar spacing and cracking', '§3.12.11, Table 3.28', 'Clear gaps and prescriptive crack-control spacing where applicable. Check actual project serviceability separately.', code + '#page=101'],
  ['Bearing eccentricity', 'FHWA GEC 6, §6.4.1', 'Effective plan area for a bearing-capacity screen. The calculated compression profile is used separately for structural actions.', fhwa + '#page=124']
];

export const assumptions = [
  ['Structural idealization', 'Two rectangular pads and a straight monolithic strap are treated as a rigid assembly on compression-only Winkler strips. Both pads share a linear settlement shape along the strap axis. Columns and pad widths are symmetric transversely. The interior column is centred on its pad. The external column face setback is measured from the outside pad edge.'],
  ['Load path and signs', 'Vertical column loads are applied at column centre lines. Pad reactions come from integrated contact pressures. Positive shear is the algebraic upward-force sum to the left of a cut. Positive bending is sagging. Strap axial force is zero for the vertical-only load model.'],
  ['Earth and concrete weight', 'Column permanent loads should include applicable column self-weight. The app applies footing concrete weight over each pad and can add cover-soil weight, excluding the column footprint. Strap self-weight is a uniform load over the clear pad-to-pad gap. The embedded strap is part of the pad concrete volume.'],
  ['Strap support', 'The clear gap is unsupported by soil. Provide and maintain a physical void or a suitable compressible layer under the strap. The calculated strap actions are those at and between the facing pad edges. The monolithic beam section must fit at both interfaces.'],
  ['Service bearing', 'The service check compares both peak pressure and the effective-area pressure to the specified allowable pressure. When using net allowable pressure, the app subtracts the original dry overburden at each founding level from the corresponding gross pressure. Ultimate-to-allowable conversion uses qᵤₗₜ / FS with the same gross or net basis.'],
  ['Partial soil contact', 'The pressure is clipped at zero rather than allowing soil tension. A separate full-contact check flags any unloaded portion of a pad in a service pattern. Effective area uses the longitudinal eccentricity and full transverse width.'],
  ['Strength design', 'Factored gravity pressures from equilibrium drive the strap and footing checks. Only the input gravity actions and the represented imposed-load patterns are included. Project combinations with favourable permanent actions, wind, seismic, uplift, lateral forces or column moments require separate calculations.'],
  ['Pad strength and interfaces', 'The pad design checks idealized longitudinal and transverse sections and local punching. Verify the transfer of the strap end actions and local discontinuity regions with an appropriate load path and reinforcement detail. The section drawing shows schematic straight development into the pads.'],
  ['Alternative analysis', 'The conventional statically determinate strap model commonly assumes a prescribed pressure resultant, often centred on each pad. The selected rigid-strip model adds compatibility and permits individual pad eccentricity and contact loss. Use a calibrated flexible beam/plate plus compression-only soil model where strap or pad flexibility, settlement, or local effects govern.'],
  ['Project checks', 'Confirm applicable code acceptance, geotechnical capacity and stiffness, groundwater, settlement, durability, exposure, fire, serviceability and constructability. The app checks type 2 ribbed longitudinal bars and the declared scope. Drawings require project detailing and independent checking before construction.']
];

export const projectChecks = [
  { label: 'Project load combinations and geotechnical verification', status: 'REVIEW', detail: 'Verify favourable permanent factors, other project actions, bearing parameters, groundwater and settlement.' },
  { label: 'Serviceability and durability', status: 'REVIEW', detail: 'Check crack width, deflections, exposure, cover, fire and ground chemistry for the project.' },
  { label: 'Monolithic strap-to-pad load transfer', status: 'REVIEW', detail: 'Verify local force transfer, confinement, interference with pad/column bars and construction detailing.' }
];
