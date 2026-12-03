# SLP Layout Studio

A 2D plant-layout editor with Systematic Layout Planning (SLP) tools. It runs in the browser, with nothing to install.

**Open it:** https://kenshal.github.io/slp-layout-studio/

## What you can do
- Draw boxes (B), name them as you draw, and see each box's size (e.g. "12 × 10 m").
- Draw, move, reshape and delete arrows (A), and add notes (T).
- Change the site size with the Width and Depth fields or by dragging the blue corner. Rulers in metres run along the edges.
- Import an Excel layout (.xlsx). Its shapes, coloured cells and arrows become boxes and arrows.
- Group boxes into categories (Production, Utilities, Assembly…). Admins can add, rename, recolour and delete categories, and "Colours: By category" paints each box in its category colour.
- Rate box pairs A/E/I/O/U/X in the relationship chart. The SLP flow score is the sum of weight × rectilinear distance; lower is better.
- Export to PNG, SVG, CSV or a project file (JSON).

## Who can change what
- **Anyone with the link** can view the layouts.
- **Editors** sign in with an email link and can change layouts. An admin adds them through the Editors button.
- **Admins** can also manage categories and editors.

The database enforces these rules itself (Supabase Row Level Security; see `supabase/`), so they hold even if someone bypasses the app. Every layout change is kept in a history table that can't be edited.

## Files
- `index.html`, `css/`, `js/`: the app. Libraries are bundled in `js/vendor/`, with no CDN.
- `data/seed-sheets.json`: the starting layouts, generated from the original workbook with `tools/make-seed.mjs`.
- `supabase/schema.sql` and `supabase/02_private_helpers.sql`: the database and security rules, applied in that order.
- `tools/serve.mjs`: a local server (`node tools/serve.mjs 4620`).
