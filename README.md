# SLP Studio

Plan and improve factory layouts with **Systematic Layout Planning (SLP)**. It runs in the browser, with nothing to install.

**Open it:** https://kenshal.github.io/slp-layout-studio/

## What you can do
- **Guided SLP course.** Ten steps take you from P-Q-R-S-T inputs to a printed recommendation:
  - activities
  - routes and the from–to chart
  - relationship chart and diagram
  - space check
  - generated block-layout options
  - practical checklist
  - scoring (material handling, closeness, weighted factors)
  - report

  You can plan inside any activity, up to 3 levels deep. Open **Guide** in the editor, or **Start the free SLP course** on the home page.
- **Projects.** Sign in with a 6-digit email code, then pick or create a project (for example "Production Center Chakan"). Each project has its own layout tabs and categories.
- **Roles per project:**
  - **Owner:** everything, including deleting the project.
  - **Admin:** edit, delete layout tabs, manage categories and members.
  - **Editor:** edit layouts.
  - **Viewer:** read only.
- **Draw to scale.** Boxes show their size as you draw ("12 × 10 m"). You can draw, move and reshape arrows and add notes. Rulers run along the edges, and the site can be resized.
- **Import Excel layouts (.xlsx).** Shapes, coloured cells and arrows become boxes and arrows.
- **Categories and colours.** Owners and admins manage them, and "Colour by category" paints each box in its category colour.
- **Relationship chart.** Rate pairs A/E/I/O/U/X. The flow score is the sum of weight × rectilinear distance; lower is better.
- **Try it without an account.** A sandbox saved in your browser, starting from a fictional demo factory.

## Security
- Every project is private to its members. The database enforces this itself (Supabase Row Level Security; see `supabase/schema.sql`).
- Signed-out visitors can read nothing.
- Every layout change is kept in an append-only history.
- A strict Content-Security-Policy is set, all libraries are bundled in `js/vendor/` (no CDN), and every loaded project is sanitised.

## Files
- `index.html`, `css/`, `js/`: the app. The guided study is in `js/guide.js`.
- `data/demo-factory.json`: the fictional demo plant (`node tools/make-demo.mjs`).
- `supabase/schema.sql`: tables, permission rules and functions.
- `tools/serve.mjs`: a local server (`node tools/serve.mjs 4620`).
