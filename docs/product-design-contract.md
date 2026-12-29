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
