# nutrition

A **food diary** on your Solid pod. Optional (install from the store), not a default app.

Competes with closed nutrition apps on the two things they're worst at:

- **Open food data** — lookups come from [Open Food Facts](https://world.openfoodfacts.org)
  (open, crowd-sourced, free, no API key, CORS), with **search and barcode scan**
  (via the browser's `BarcodeDetector` where available).
- **Your data is yours** — your diary, goals and custom foods live privately on
  **your pod** (`/private/nutrition/`), not a silo that sells or leaks it. Free, no ads.

## Features (v1)

- Per-day diary with **breakfast / lunch / dinner / snack**.
- **Search** Open Food Facts → pick a food → grams → logs scaled calories + macros.
- **Barcode scan** (where `BarcodeDetector` is supported) → Open Food Facts lookup.
- **Quick add** (name + kcal).
- **Calories + protein/carbs/fat vs your goals**, with bars; editable goals.
- Day navigation.

## Data

One file per day at `<pod>/private/nutrition/<date>.jsonld` (entries with
`name`, `meal`, `grams`, and `kcal`/`protein`/`carbs`/`fat`, aligned with
schema.org nutrition concepts); goals at `goals.jsonld`. Reads/writes via
`window.xlogin.authFetch`.

## License

AGPL-3.0-only.
