# About page builder — plan

Spec: "ABOUT PAGE: FULL RICH-TEXT PAGE BUILDER" (sections 0–18). Work goes phase
by phase (spec §17); each phase ends with tests, a short summary and a wait for
"continue". Repos: `khi-webiste` (public site + shared schema), `khi-dashboard`
(designer), `khi_backend` (API). Server 178.105.80.251 only — Koha and the
archive are out of scope.

## Where it started (2026-12-01)

Already built before this plan: one rich document per language
(`about_pages.rich_body_*`), designer with language tabs, devices, preview,
image layouts, cards, video; sections (`section.rc-sec`, text kind) with
background / padding / width / min-height / anchor / per-device hide;
append-only `about_page_versions`. The page was **published** (10:16 UTC) and
every designer save went live immediately — phase 1 fixes that.

## What exploration found

| Area | Finding | Consequence |
|---|---|---|
| Shared editor | `khi-dashboard/components/shared/tiptap-editor.tsx` (TipTap 3, tables, slash menu) used by other forms | Untouched. About uses its own extension set from the shared schema (opt-in, §14) |
| Shared schema | `khi-webiste/src/rich-page/` ↔ `khi-dashboard/lib/rich-page/` byte-identical (`scripts/sync-rich-page.mjs`, MANIFEST test) | Every new node/style lands here once, used by editor and website |
| Uploads | `POST /api/v1/media/upload` (R2), no listing endpoint | Media library needs a small backend list endpoint (phase 6) |
| About storage | `about_pages` (+ draft/version columns from phase 1); legacy body/founder/team/partners kept | Old fields stay until you confirm |
| Public render | `src/lib/rich-page/render.ts`: sanitize → TipTap schema → HTML, server-side; no editor code shipped | Same pattern for every new block; small client islands only where a block needs JS |
| Fonts / colors / spacing | Site tokens in `src/app/globals.css` mapped to `--rc-*`; container breakpoints 40rem / 64rem | Text styles + theme panel write these tokens |
| Icons | Heroicons (both apps), Simple Icons (website) | Icon blocks store a name from an allow-list, rendered as inline SVG server-side |
| Dark mode | Website has none | Light/dark switch and dark variants are skipped (spec: "if the site has dark mode") |
| Contact form | Website posts messages to the backend (`submitContactMessage`) | Contact form block reuses it (16.5) |
| Analytics | None | 16.11 analytics events skipped |
| Translation / AI | None | 16.11 translate helper skipped |
| Caching | Website runs uncached (`API_REVALIDATE_SECONDS=0`), `/api/revalidate` exists, `REVALIDATION_SECRET` unset | Phase 12: cache About by tag, revalidate on publish (needs the secret in `.env`) |
| Dashboard UI language | Sorani only (`messages/ckb.json`) | New dashboard strings are Sorani; website strings in both languages |

## Data format (extend, do not invent)

- Content stays the editor's sanitized HTML with `data-*` settings; inline
  `style` is never free — it is rebuilt from validated `data-*` values as CSS
  custom properties (same as images and sections today).
- Page = `section.rc-sec+`. `data-kind="text"` holds normal blocks;
  `data-kind="free"` holds `div.rc-free-item` children with per-device boxes
  `data-d` / `data-t` / `data-m` = `x y w rotate z` in % of the section
  (tablet/mobile optional = automatic), plus `data-lock`, `data-hidden`,
  `data-name`.
- Tables: TipTap table nodes (`table/tr/th/td`, colspan, rowspan, scope)
  with allow-listed classes/data for presets, borders, mobile mode.
- Page-level design (text styles per device/language, theme, saved colors,
  custom styles): one JSON document per page (`rich_settings_draft` /
  `rich_settings`), validated on the server against a schema and emitted as
  CSS custom properties — versioned with the documents.
- Server: jsoup allow-list grows with each node; every number range-checked;
  colors = hex/rgb or palette names; fonts from the approved list; links
  http/https/mailto/tel/WhatsApp/internal; embeds YouTube/Vimeo/Maps/OSM.

## Libraries (only when needed)

- `@tiptap/extension-table*`, `subscript`, `superscript`, `highlight` — the
  dashboard already has them; the website gets the same versions so it can
  render what the editor stores (phases 3–4).
- `qrcode` (small, local generation) — only for the QR block (16.5).
- Optional `lowlight` for code highlighting, run on the server (no client JS).
- Animations, sorting, lightbox, counters: small own scripts loaded only by
  pages that use them; carousels reuse `embla-carousel` (already on the site).

## Phases

| # | Phase | Status / notes |
|---|---|---|
| 1 | Backup, migration, version history | **Done**: draft/publish/discard, autosave, conflicts, versions with restore into the draft, confirmed + undoable deletes |
| 2 | Sections, shared stylesheet, WYSIWYG, devices | **Done**: drag-reorder, "+" between sections, hide everywhere (editor keeps hidden sections visible, dimmed), columns 2–4 (drag dividers, presets, stack / reverse on phones), spacer with drag height; website = Preview = editor, element by element, at 3 widths × 2 languages |
| 3 | Text formats, lists, paragraph settings, text styles, writing tools | Large: Format dropdown with live preview, H1–H6 + "style as", quotes/callouts/code, inline formats, Text styles panel, find/replace, counts |
| 4 | Tables | TipTap tables + presets, merge/split, resize, paste Excel/Word, CSV, mobile modes, visitor sorting/search |
| 5 | Links and buttons | Link types, picker of site pages/anchors, link card, buttons/groups, "Check links" |
| 6 | Images and media library | Upload progress, library endpoint, crop + focal point, border/shadow/rotation, lightbox |
| 7 | Text boxes and cards | Text box node; card icon/badge/button/presets, hover, carousel, cross-group drag |
| 8 | Free layout | Free sections, drag/resize/rotate, guides, multi-select, layers, per-device layouts |
| 9 | About blocks | Timeline, stats, testimonial, FAQ (+schema), logos, gallery, video upload, map, social, icon, shapes, TOC |
| 10 | Animations | Entrance + hover, reduce-motion, "Play animations" |
| 11 | Editor experience | Insert panel, settings panel tabs, breadcrumb, templates, copy layout from other language, checker, shortcuts |
| 12 | Public page polish | SEO, caching + revalidate on publish, srcset, fonts, Lighthouse 90+ |
| 13 | Core check | Full test of 1–12 |
| 14–19 | Extras (§16) | After the core is checked; analytics / translation / dark mode skipped (no service / no dark mode) |

Every phase: backup before any data change, new features opt-in for About
only, other editor forms unchanged, deploy behind the draft (visitors see
nothing until you publish).
