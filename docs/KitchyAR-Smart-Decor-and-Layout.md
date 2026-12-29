# KitchyAR — smart detail and decor contract

## Placement UI
- Cabinet: base and upper independent toggles; wardrobe: simple, pantry and drawers. Corner: L, 45°, blind, tall; special: freestanding island, attached peninsula and open/glazed decor.
- Detail placement captures a single selected position with the existing measure gesture; orbit is suspended during capture. Existing units are cut/replaced transactionally and appliance overlaps are rejected.
- Smart Design schematic is a coarse equipment and furniture plan, **not** a front/unit drawing. Equipment pins are requested centers. Existing equipment is fixed. Island axis/length/orientation and peninsula wall/end/length are user-adjustable. A dining set can be dragged and rotated, including round four-seat (112 cm diameter). Its envelope includes chairs.
- Automatic detail generation uses the reference metadata (island, peninsula, shelving/glass). It uses real cabinet replacement for generated corner runs only. Automatic islands require adequate clearances. Report skipped detail or invalid requested placement, rather than silently placing it somewhere else. Applying style to an existing kitchen does not regenerate appliance locations or insert an unsolicited island.
- Classic development deferred.

## Decorative GLBs
- 41 selected local self-contained separately versioned GLBs. 37 supplied by the user and 4 additional distinct assets. No new procedural accessory model or external runtime source call. Models keep authored geometry, PBR color and proportions; fit actual catalog footprint. Provider and declared license in asset manifest and source CSV.
- Each model loads on demand from the application origin, not at app start. Browser CacheStorage kitchyar-decor-v1 stores validated binary GLBs by versioned URL. A second scene uses the same cached immutable mesh template and material. Browser may evict local cache if storage is cleared or quota policy requires; persistence requested once on the user action. No claim of full-app offline availability.
- Smart decor is display-only and follows host cabinet. Never added to cut list or costing. On real shelves place small objects or books only if height/depth permits. Gas/sink have exclusion spans; powered coffee-zone objects use wider clearance, and stools are checked on the floor behind an overhang. All asset variants are present but only auto-eligible suitable items populate the scene. Existing decor is replaced on a new smart-decor run.
- Models are selected from verified local catalog; template clone disposal skips shared GPU resources and pending load cannot repopulate disposed scene anchors.
- Test suite includes GLB headers/embedded references, offline cache re-read, collision/placement, cutlist separation, actual cooktop widths, physical corner assembly and table placement.
