# Detail unit editing contract (manual phase)

This phase introduces manual contextual tools. It does not automatically add corner, decor, peninsula or island groups to smart-kitchen recipes.

- Replacement is atomic: use an interval on a cabinet tier, preserve valid residual body lengths and local door/shelf coordinates, and reject a replacement that would silently remove equipment, an opening, an attached group or another conflicting body.
- A corner belongs to both connected wall runs. The selected tier determines floor/upper placement; tall corner replacement consumes both tiers. L, diagonal and blind configurations share the corner assembly and its plan geometry. The supported wall intersection is an interior right angle.
- Buildable decor carries shape, shelves, glass and lighting metadata. Open shelves and board frames are manufacturing parts; glass and lighting are not MDF cut parts. Square, chamfered and quarter-round ends have distinct geometry.
- A peninsula is an attached independent run, and an island is a free independent run or a synchronized back-to-back pair. The group owns its countertop overhang, finished ends/back and optional waterfall ends. Group placement, movement and collision checks must preserve attachments. Clearances are advisory below 100 cm, with a stronger warning below 90 cm.
- Decorative objects are a separate display-only collection anchored to runs, shelves or countertops, not MDF inventory. Smart decor distributes lightweight models and avoids equipment.
- Confirm/cancel and undo apply through the normal editor draft/history path. Generic smart door filling must not destroy special assemblies.
- Separate stone/glass purchasing schedules, island-specific appliance layout/ceiling hood automation, and automatic style selection of these details are outside this phase.

Regression tests: `src/cad/detailUnits.test.ts`; included in `test:manufacturing`.
