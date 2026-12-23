# Unit-based cabinet design and production contract

- Cabinet runs own their endpoints; their manufacturing bays are recalculated in real time. Cabinet body drag moves an adjacent legal seam and never moves a whole cabinet run. Appliance footprints and corner overlap anchor their openings, but an equipment-containing carcass may grow or shrink independently of the appliance. Outer handles control run length.
- Hinged fronts are nominally 40–60 cm per leaf; paired leaves, drawers and usable pantry units are preferred to dead gaps. Equipment openings are not carcasses. A machine opening has no bottom, roof, back or inherited panel.
- Framed refrigerator: independent full-height side boards; 50 mm front and 50 mm return strips with 45° joints. Linked upper cabinet has two spanning boards and no duplicated sides or back. Real refrigerator height and physical model remain independent.
- At a right-angle corner, upper boxes interact when elevations overlap, irrespective of wall/wall-deep classification. Owner creates the physical corner bay with a 40 cm usable access front and 5 cm clearance stile when space allows; non-owner reserves the overlap as a void. Explicit left/right blind corner units are available in unit placement. Explicit two-access L and diagonal 45° corner assemblies own one physical carcass; a return footprint reserves the other wall without duplicated stock. The cut list records a rectangular stock blank plus its actual plan contour. Blind corners remain supported.
- Cut Master obtains unit stock from the same generator as the 3D carcasses. Imported records include material/color/texture signature, thickness, directional grain only for directional materials, banding edge flags, 45° miter edge and groove offset/width/depth/length. Rotation transforms edge metadata. Back and drawer bottoms use separate material groups.
- Patterned imported stock cannot be made nondirectional in Cut Master; orientation must match sheet grain. Manual pieces can still be configured manually. Imported layouts regenerate when the project part fingerprint changes.
- Production output remains rectangular blank planning; machine-specific CNC toolpaths, arbitrary angled joints, and detailed fittings are not certified by this contract.

## Live unit editing

- Equipment anchors stay fixed during unit seam resizing. Sink, cooktop, dish rack and hidden-hood carcasses may resize between neighbouring feasible anchors without moving a cabinet run.
- An appliance move edits the anchor only. Reflow owns the complete mapping of doors, handles, shelves and carcass parts to stable unit IDs; obsolete individual-door deletion passes must not run for live units.
- A useful newly available pantry is immediately fronted during equipment movement; it disappears with its front and stock when its neighbour absorbs its span. Machine voids retain their fixed appliance width.
- Rectangular cabinet runs can be drawn independently of room walls for base and tall units. Their internal coordinate axes are not room geometry and are excluded from wall rendering, room floor and wall junctions.
- Existing unit-based projects migrate to the current corner and equipment-core schema. Legacy non-live behaviour is retained only for compatibility; do not apply its independent door or corner trimming passes to a live run.

## Deterministic equipment drags (layout v2)

- Every preview and final commit derived from a drag checkpoint must reconcile against that same checkpoint, never the previous preview. Releasing at the already-previewed position commits that state without reintroducing old unit dividers.
- If incoming unit equipment cores disagree with physical anchors, this is a structural reflow, not a manual door or divider edit. Old equipment layouts migrate once, rebuilding derived dividers without fixing obsolete automatic pantry seams.
- Cooktop carcass width is centered on the fixed cooktop footprint. Both boundaries resize together within the legal available span; the appliance itself does not move or resize. Snap non-exact gas moves away from useless slivers, accounting for symmetric carcass margins.
- Auto pantry count is determined by actual remaining useful space, not accumulated seams from previous previews. Preserve fronts and shelves by unit identity during the structural transaction.


## Wardrobe manufacturing (2026-12-23)

- Tall kitchen cabinets remain modular independent by default; closet runs use a single shared 16 mm partition between adjacent solid bays by default. Explicit construction mode overrides the default. Cut stock, side mounting faces, interior shelves, rails and front geometry share those boundaries. A shared partition carries back grooves on both faces; machine openings and blind-corner joints do not share a partition.
- Authored wardrobe plans own their structural bays. The general kitchen reflow must not discard valid bays, fronts, drawers, shelves, or rails. Structural and dimensional edits reconcile the plan, with invalid dimension changes rejected rather than silently losing contents.
- Nominal hinged leaf width remains 40–60 cm. A narrow functional pull-out is a separate hardware class; a 61–79 cm span can use a valid hinged leaf plus a pull-out instead of two undersized hinged fronts.
- Tall hinge front height defaults to 210 cm; per-run cap 120–220 cm. Kitchen tall runs prefer the actual adjacent countertop and wall cabinet top lines when legal. A horizontal partition at the upper compartment boundary is actual stock for tall/closet units, except where equipment occupies the partition. Equipment aperture masks only that vertical part of the front.
- New wardrobe drawers default to 20 cm per drawer; legacy aggregate stacks retain compatibility. A physical recessed plinth is continuous across matching solid runs, including across adjacent boxes, never through washing or dishwasher voids. Keep one piece where it fits; split only above the permitted stock length (360 cm maximum, or a smaller approved sheet limit).
- Built-in appliance support shelves are emitted by the same physical blank generator as other carcass panels, fit between the actual side faces, and appear in the scene and CutMaster.
- Explicit blind corner wardrobe retains a canonical corner bay and its own shelves and front. True L/45 assemblies use separate canonical corner geometry; the blind option does not pretend to be either of those.
- CutMaster remains a panel cut list, not a certified manufacturing drawing: hardware drilling, installed clearances prescribed by the actual hardware and appliance suppliers, and joined/non-rectangular corner stock require further validation.

## Production revision (2026-12-23)

- The nominal built-in installation envelope is shared by 3D, unit fronts and cut stock. A centered oven can share a gas bay; its mounting cheeks, face fillers and removable horizontal fascia are physical stock. No top shelf through the hob service void or solid back through the built-in housing. A supported upper microwave requires adequate depth and ventilation space; equipment height is never scaled down to make it fit. Manufacturer-specific installation, ventilation, fastening, electrical and gas clearances still require verification before production.
- An upper microwave alone defaults to the bottom shelf; a tall microwave alone defaults to 110 cm, subject to the available opening. Do not apply base-unit placement logic to upper housings.
- Ordinary face frames enter the same manufacturing generator as carcass stock; vertical ends use a face and a mitered return, not repeated exterior body panels. Upper bottom trim stops and returns at hood openings; tall/standard transitions can accept face frames. Stock dimension changes do not alter the outer design. The top face projection is currently 3 cm.
- Interior drawers have 30 mm mounting spacers and reduced mounting width; the external door remains independent. A hardware supplier must confirm hinge, rail and fastening details.
- PackingSolver reuses its loaded browser worker after successful solves and caches validated certificates for identical input. Static WASM/worker files are cached by engine revision; errors/cancellation dispose of the worker. Material, thickness, grain, profile and edge data must remain associated with the stock. CNC profiles rotate with their stock blanks and are exported as coordinates in the PDF.
- Production adjustment is an explicit, user-confirmed candidate search, never an invisible cut-list alteration. The planner may propose brace breadth 7/9/10 cm or a smaller plinth stock limit only if the currently selected material's feasible packing uses fewer sheets (or an uncuttable layout becomes feasible), with other groups unchanged. Review structural requirements and supplier specifications before approving. The project and regenerated physical blanks are authoritative. Never infer that the heuristic guarantees a global optimum.
- New rules supersede earlier fixed door height, per-unit plinth, unsupported angled corner and duplicate appliance installation rules. Tests must validate the resulting physical stock and stable ownership, not merely visual geometry.


## Independent physical front leaves

- The carcass column remains canonical. Each pencil-created horizontal leaf has a stable ID, a separate handle, color, style, hardware and opening mechanism. The panel projection is shared by selection, 3D, elevation and CutMaster; never use the parent's lift kind ahead of a leaf's pull-out hardware.
- The handle setting determines normal hinge side (the handle is the opposite opening edge); centered lower handles may infer a top hinge only when the leaf dimensions and height allow it. Push-to-open is a handle choice, not a separate toolbar brush. Special hardware takes precedence over handle direction. Jack, corner and pantry eligibility is checked in both the UI and domain operation. Corner 135 hardware is conditional on an actual corner; collision-safe swing limits remain separate from hardware catalog angle.
- A pantry occupies only the selected door's physical region. Incompatible shelves are omitted or shortened within that region, preserving the authored original. Physical compartment dividers and local pantry mounting sides are generated with cut stock. Equipment openings and minimum sizes remain protected. Supplier-specific rail fixings and hole patterns still require verification.
- Deprecated standalone door/style/hardware/handle brushes are not selectable in the main toolbar; the pencil and door settings own these edits.
