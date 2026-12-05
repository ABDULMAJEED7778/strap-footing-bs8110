# Strap Footing Design

Open **index.html** in a current version of Edge, Chrome, Firefox or Safari. The app runs locally without a server, installation, or network connection. It opens with the example geometry and editable gravity loads. Your browser may remember changes on the same device. **Reset sample** restores the original inputs.

## Workflow

- **Model inputs** groups geometry, column loads, material properties and geotechnical parameters. The plan, section, moment and shear views update as you edit.
- **Loads & bearing** shows the load take-down, separate pad reactions and resultant locations, bearing checks and force and moment equilibrium. Choose a service or ultimate load pattern to inspect its individual results.
- **Strap beam** shows the ultimate action envelope, signed moment and shear diagrams, top and bottom flexure, links and straight anchorage checks. Expand the calculation trails to see formulas, values, units and clause references.
- **Footing design** shows the X and Y reinforcement, one-way shear, straight bar development and local punching screens for both footings.
- **Drawings & detailing** shows the plan, longitudinal reinforcement, typical strap cross-section and linked bar schedule.
- **Design summary** brings the check results together. **Print report** opens a report with the inputs, results, diagrams, calculation trails and design basis. Use **Print or save PDF** to send it to the browser's print dialog.
- **Design basis** lists the adopted method and links to BS 8110-1 and FHWA source material.

## Design basis

The calculation uses BS 8110-1:1997 with amendments 1–4 for reinforced concrete. It assumes vertical gravity loads, monolithic connections, rigid pad-to-pad compatibility, and compression-only support beneath the two pads. The strap is unsupported in the clear gap. Service pressures are checked on the selected gross or net allowable basis. The strength checks use four imposed-load patterns with adverse permanent-load factors.

The example includes two 2.20 m square pads, 4.20 m column centres, a 300 × 600 mm strap and 180 kN/m² gross allowable bearing. The assumed pad thickness is 680 mm and the external column face setback is 100 mm. Project review covers applicable combinations with favourable permanent actions, settlement, groundwater, lateral effects, exposure and serviceability, and the local beam-to-pad transfer and construction details. Numerical checks and project review items contribute to the overall status.

## Edit the app

The source is in this folder. After editing the HTML template, stylesheet or JavaScript modules, run `node build.mjs` here to regenerate the standalone `index.html`.

Run `node --test verify.mjs` to check the sample, load and moment equilibrium, bearing modes, contact loss, input sensitivity and validation.
