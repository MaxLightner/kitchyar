# Executable style gallery — photo recipe contract

All 51 reviewed research photos have a dedicated `research-<referenceId>` recipe. The original photo metadata and source attribution remain separate from the executable CAD recipe. The eight earlier visible presets remain selectable; the ninth legacy ID is retained for project compatibility.

## Rules
- Seven mutually exclusive style tabs, each split into light and dark references.
- Each research recipe explicitly chooses the actual catalog MDF for base, upper, deep upper and tall cabinets plus countertop, backsplash, floor, front profile, handle type/finish, hood and a smart layout preference. Material codes indicate the suggested product, not identification of the manufacturer's original photographed product.
- Application to an existing kitchen is kitchen-wide. It does not run the appliance-placement solver. Only compatible simple/stepped upper transitions and hood changes are allowed; an appliance-bearing or protected assembly is not removed to meet a style.
- Apply structural transitions and reconcile live bays before assigning front models and hardware. Do not reflow from the pre-style snapshot after the recipe has been assigned.
- The smart wizard uses the style to influence the newly solved arrangement and then applies the same visual recipe. New fronts in a styled run inherit its preferred style and hardware finish.
- All research images are local lightweight WebP thumbnails; open previews inside the gallery. The explicit source links remain available separately.
- Mixed recipes distinguish CNC base and flat upper fronts. Existing glass fronts and specialized pantry hardware retain their special construction.

## Limitations / next phase
The current CAD geometry supports flat and simplified CNC fronts, not exact Enzo/classical raised profiles, ornament, crown moulding, fluting, gold inlay, custom niches, island/peninsula geometry or new glass display arrangements. These features are identified as approximations rather than silently invented. The available colors cannot match every photographed hue exactly (e.g. dusty blue); the closest verified catalog sample is selected and displayed. A photographed finish is not proof of its production process or cost. Wood floor/backsplash previews reuse the available surface images; their construction specifications are not inferred.

The style-specific regression suite verifies all 51 local photos, catalog base colors and thumbnails, dedicated executable recipes, existing-kitchen application, and smart-design application. The test also verifies that converting an occupied stepped upper to a simple style retains its installed appliance. Existing failures outside the gallery remain separate regression work.
