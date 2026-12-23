# Unit-based cabinet design and production contract

- Cabinet runs own their endpoints; their manufacturing bays are recalculated in real time. Cabinet body drag moves an adjacent legal seam and never moves a whole cabinet run. Appliance footprints and corner overlap anchor their openings, but an equipment-containing carcass may grow or shrink independently of the appliance. Outer handles control run length.
- Hinged fronts are nominally 40–60 cm per leaf; paired leaves, drawers and usable pantry units are preferred to dead gaps. Equipment openings are not carcasses. A machine opening has no bottom, roof, back or inherited panel.
- Framed refrigerator: independent full-height side boards; 50 mm front and 50 mm return strips with 45° joints. Linked upper cabinet has two spanning boards and no duplicated sides or back. Real refrigerator height and physical model remain independent.
- At a right-angle corner, upper boxes interact when elevations overlap, irrespective of wall/wall-deep classification. Owner creates the physical corner bay with a 40 cm usable access front and 5 cm clearance stile when space allows; non-owner reserves the overlap as a void. Explicit left/right blind corner units are available in unit placement. Angled corner machining is outside the rectangular-cut contract.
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
