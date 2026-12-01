# About page → rich page

The About page below the hero is one rich document per language, designed in
the dashboard (About → "کردنەوەی دیزاینەر"). Stored next to the old fields:

| column | meaning |
|---|---|
| `about_pages.rich_body_ckb` / `rich_body_kmr` | the documents (sanitized HTML) |
| `about_pages.rich_published` | website shows the documents (`true`) or the old sections (`false`) |

`body_*`, founder fields, `team_members` and `partners` are never written by
any of this — they are what the website shows while `rich_published = false`.

Shared code (byte-identical in the dashboard): `src/rich-page/` — schema,
stylesheet, text helpers. Edit here, then `node scripts/sync-rich-page.mjs`.

## Backup (before any migration)

```sh
scp scripts/about-rich-page/about-backup.sh root@SERVER:/opt/khi/backups/   # once
ssh root@SERVER sh /opt/khi/backups/about-backup.sh /opt/khi/backups/about-rich-page-$(date +%Y%m%d-%H%M)
scp -r root@SERVER:/opt/khi/backups/about-rich-page-… ~/Documents/KHI-backups/
```

The folder holds `pg_dump`s (SQL + custom format) of the About tables, JSON
exports, the UI text blocks, every About image file and the rendered pages.

## Migrate (non-destructive, safe to repeat)

```sh
npx tsx scripts/about-rich-page/migrate.mts <backup-dir>            # dry run + checks
npx tsx scripts/about-rich-page/migrate.mts <backup-dir> --apply    # write
npx tsx scripts/about-rich-page/migrate.mts <backup-dir> --verify   # re-check the DB
```

The dry run refuses to continue unless every word, image and link of the old
page is in the new document, in order. `--apply` only fills columns that are
still `NULL` (a second run prints `UPDATE 0`), and never publishes.

## Undo

`<backup-dir>/migration/rollback.sql`:

1. **Soft** (instant): `UPDATE about_pages SET rich_published = false;` — or the
   dashboard button "گەڕانەوە بۆ پەڕە کۆنەکە". The old page is back exactly.
2. **Full**: also `rich_body_ckb = NULL, rich_body_kmr = NULL` (drops edits made
   in the designer; re-running the migration recreates the documents).
3. **Data restore** (only if something else went wrong):
   `pg_restore -d khi_web_db --data-only -t about_pages … about-tables.dump`.
