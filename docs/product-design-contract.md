# KitchyAR — Design DNA and regression contract

Reference revision: 5739c09e67fcd4e757ac2df98c4f96915e06ed57.

This contract records the product owner's recent decisions. It does not authorize speculative changes to working features.

- Keep the current spatial layout: project/navigation controls above, editing rail at the side, drawing and insertion tools below. Preserve the compact Cut Master lower workbench and the visual door/fridge inspectors unless a specific problem is reproduced.
- Smart defaults mean the environment makes a viable initial proposal (e.g. height-aware fronts), then lets the user override it. Never silently replace an explicitly chosen model or untouched manual decision.
- Fewer operations; related properties together; contextual, touch-sized buttons and thumbnails rather than duplicated controls or long forms.
- One tap selects. Tool options are explicit. Two fingers navigate/pan/zoom; they must not change tool options or models. A drawing operation starts at pointer-down and ends at pointer-up when applicable; camera navigation is separate.
- A manual edit is parametric: keep stable identities and ownership, resolve only affected geometry and constraints, and protect unrelated objects. Rendered meshes are derived, not authoritative.
- Preserve transaction/confirm/cancel, Undo/Redo, saved projects and revisions, and manufacturing data. Do not change old serialized data without a migration and test.
- Apply design changes consistently across plan, elevation and 3D. Add new UI only when needed for the task.
- Evidence levels: confirmed defect, obsolete decision, UX redesign, or unverified hypothesis. If uncertain, preserve working behaviour and document the specific test.
- Release gate: compare the candidate against the baseline through actual pointer/touch interactions at tablet dimensions, plus typecheck, regression tests, build, and manufacturing outputs. Passing compilation alone does not establish usability. No merge or deployment until the affected scenarios are verified.

## 2026-12-30 — Smart layout and intentional front overrides
- Insertion creates the carcass, associated fronts and handles in a single edit. A tall cabinet is aligned to the existing upper-top line; exposed external tall sides reach the floor. A hob owns a hood service bay; exposed hood service openings have a closing roof.
- Automatic ordinary hinged doors target 40–60 cm. A designer's explicit pencil/eraser edit may intentionally exceed normal width or height; preserve that override through regeneration, rendering and the cut list. Warn about unusual fabrication dimensions rather than silently replacing the choice. Door seams are not carcass dividers; never alter equipment openings when removing facade seams.
- Upper lift-front pencil mode converts to hinged vertical leaves within the same unit; the horizontal pencil can create two stacked leaves in a narrow upper.
- Smart layout labels belong to the equipment on the plan, not wired callouts. Pinning and dragging preserve unaffected valid positions; solve once after release. Prefer viable clearances, a useful sink–hob–fridge work triangle, laundry/dishwasher next to the sink, oven near hob and worktop space around cooking. Do not overlap or silently force a model if no valid fit exists.
- Smart lighting can follow the style. Decorative objects are placed on explicit request, are individually editable, and remain on actual safe supporting surfaces. Rotation/mirror works on supported whole objects, not individual derived meshes.
- New revision copies the previous design by default, with optional equipment removal; the source revision is unchanged.
- Style reference photos may specify display-glass accents in selected appropriate upper/tall units, not merely a uniform door finish. All style categories fit on a single compact row.
