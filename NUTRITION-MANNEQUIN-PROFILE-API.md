# Mannequin profiles

The questionnaire UI is independent of the mannequin renderer. Renderer profiles register with `window.registerNutritionMannequinProfile(...)` after `nutrition-mannequin-engine.js` loads. The questionnaire shows a profile selector when more than one profile is registered.

## API v1

A profile object provides:

- `id`: stable lowercase identifier using letters, numbers and hyphens.
- `label`: name shown in the questionnaire.
- `apiVersion: 1`.
- `sourceHtml`: path to the prototype HTML used as the source.
- `createComparison(container, initial)`: synchronously returns a controller.
- `compositionLimits(profile)`: optional body-composition bounds function.

The controller implements `setStates(before, after)`, `setHeight(heightCm)`, `setComparisonMode(visible)`, `setGrid(visible)`, `setZone(index, normalizedValue)` and `destroy()`. Each state has `sex` (`male`/`female`), `weightKg`, `heightCm`, `fat` (percent), and optional `cup` (0–5). Zone values range from 0 to 2.

## Adding a prototype

Keep the supplied HTML as the visual source. Add a small local adapter that ports its renderer and registers the API v1 object; do not evaluate arbitrary HTML at runtime or load Three.js from a CDN. Add a meta tag named `nutrition-mannequin-profile-{id}` with the adapter script URL to `index.html` and the standalone preview. The client loads these adapters after the built-in engine. Once registered, the profile label appears in the selector; the questionnaire, FMI/FFMI summary and Before/After flow do not need to be rewritten.

The built-in `makehuman-mass-fat` profile is registered by `nutrition-mannequin-engine.js`.
