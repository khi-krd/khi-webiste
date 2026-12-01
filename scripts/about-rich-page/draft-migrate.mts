/**
 * About page builder — draft + version-history migration (non-destructive,
 * idempotent). Run AFTER the rich-page migration (migrate.mts).
 *
 *   pnpm tsx scripts/about-rich-page/draft-migrate.mts <backup-dir>            # dry run + checks
 *   pnpm tsx scripts/about-rich-page/draft-migrate.mts <backup-dir> --apply    # write
 *   pnpm tsx scripts/about-rich-page/draft-migrate.mts <backup-dir> --verify   # re-check the DB
 *
 * <backup-dir> is a folder made by about-backup.sh. What visitors see
 * (`rich_body_*`, `rich_published`) is never written. The migration:
 *
 *   1. adds the draft columns (same definitions Hibernate generates) and
 *      widens the version-kind check constraint (Hibernate's update mode
 *      never alters an existing constraint);
 *   2. records the published documents, exactly as they are, as a BASELINE
 *      version — the first entry of the history;
 *   3. seeds the draft with the same documents in the section format: one
 *      Text section per language, built by the website's own sanitizer and
 *      schema.
 *
 * Steps 2–3 only run while the draft was never written (revision 0) and only
 * if the published documents still match the backup byte for byte (md5), so a
 * second run changes nothing and a stale backup cannot be migrated.
 *
 * Checks (dry run refuses to write if any fails), per language:
 *   - the public renderer turns the draft into byte-identical HTML to the
 *     published document — publishing it would change nothing visitors see;
 *   - same words in the same order, same images (src, alt) and links;
 *   - the draft words are exactly the words of the live page's document
 *     (taken from the rendered page in the backup);
 *   - the draft is stable: parsing and serializing it again changes nothing.
 */

import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { renderRichPage } from "../../src/lib/rich-page/render";
import { compareWords, htmlToWords } from "../../src/rich-page/text";
import {
	checkDraft,
	type DraftCheck,
	draftCheckPassed,
	renderedDocument,
	toDraft,
} from "./draft.mjs";

type Lang = "ckb" | "ku";
const COLUMN: Record<Lang, "rich_body_ckb" | "rich_body_kmr"> = {
	ckb: "rich_body_ckb",
	ku: "rich_body_kmr",
};

const SERVER = process.env.KHI_SERVER ?? "root@178.105.80.251";
const [dirArg, flag] = process.argv.slice(2);
if (!dirArg) {
	console.error("usage: draft-migrate.mts <backup-dir> [--apply|--verify]");
	process.exit(2);
}
const dir = resolve(dirArg);
const out = join(dir, "draft-migration");
mkdirSync(out, { recursive: true });

type AboutRow = {
	id: number;
	rich_body_ckb: string | null;
	rich_body_kmr: string | null;
	rich_published: boolean;
};
const rows = JSON.parse(
	readFileSync(join(dir, "about_pages.json"), "utf8"),
) as AboutRow[];
if (rows.length !== 1) {
	console.error(
		`Expected exactly one about_pages row, found ${rows.length}. Stopping — ask before migrating.`,
	);
	process.exit(3);
}
const about = rows[0];
const md5 = (s: string) => createHash("md5").update(s, "utf8").digest("hex");

// ── Build and check the drafts ───────────────────────────────────────────────
const drafts = {} as Record<Lang, string>;
const checks: (DraftCheck & { lang: Lang; publishedMd5: string })[] = [];
for (const lang of ["ckb", "ku"] as const) {
	const published = about[COLUMN[lang]] ?? "";
	if (!published.trim()) {
		console.error(`${lang}: no published rich document — nothing to migrate.`);
		process.exit(3);
	}
	const draft = toDraft(published);
	drafts[lang] = draft;
	const renderedFile = join(dir, "rendered", `about-${lang}.html`);
	const liveDocument = existsSync(renderedFile)
		? renderedDocument(readFileSync(renderedFile, "utf8"))
		: null;
	checks.push({
		lang,
		publishedMd5: md5(published),
		...checkDraft(published, draft, liveDocument),
	});
}

writeFileSync(
	join(out, "report.json"),
	`${JSON.stringify(
		{
			generatedAt: new Date().toISOString(),
			backup: dir,
			aboutId: about.id,
			richPublished: about.rich_published,
			checks,
		},
		null,
		2,
	)}\n`,
);
for (const lang of ["ckb", "ku"] as const) {
	writeFileSync(join(out, `draft-${lang}.html`), drafts[lang]);
}
for (const c of checks) {
	const live = c.livePage
		? `${c.livePage.ok ? "OK" : "MISMATCH"} (${c.livePage.expectedCount} words on the live page)`
		: "not checked (no rendered page in the backup)";
	console.log(
		`${c.lang}: same public HTML ${c.sameRender ? "OK" : "DIFFERENT"}, words ${c.words.ok ? "OK" : "MISMATCH"} (${c.words.actualCount}), images ${c.images ? "OK" : "MISMATCH"}, links ${c.links ? "OK" : "MISMATCH"}, live page ${live}, stable ${c.stable ? "OK" : "CHANGED"}`,
	);
	if (!c.words.ok)
		console.log(
			"   first difference:",
			JSON.stringify(c.words.firstDifference),
		);
}
if (!checks.every(draftCheckPassed)) {
	console.error("Verification failed — nothing written to the database.");
	process.exit(1);
}

// ── SQL ──────────────────────────────────────────────────────────────────────
function dollarQuote(text: string): string {
	let tag: string;
	do tag = `rc_${randomBytes(6).toString("hex")}`;
	while (text.includes(`$${tag}$`));
	return `$${tag}$${text}$${tag}$`;
}
const [ckb, ku] = checks;
const KINDS = [
	"SAVE",
	"AUTOSAVE",
	"PUBLISH",
	"UNPUBLISH",
	"RESTORE",
	"DISCARD",
	"BASELINE",
];
const migrationSql = `-- About page builder: draft + version history. Generated ${new Date().toISOString()} from ${dir}
-- Never writes rich_body_* / rich_published (what visitors see). Steps 2–3 run
-- only while the draft was never written, so a second run changes nothing.
\\set ON_ERROR_STOP on
BEGIN;
-- 1. Draft columns + wider version kinds.
ALTER TABLE about_pages
  ADD COLUMN IF NOT EXISTS rich_draft_ckb text,
  ADD COLUMN IF NOT EXISTS rich_draft_kmr text,
  ADD COLUMN IF NOT EXISTS rich_draft_revision bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rich_published_revision bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rich_draft_updated_at timestamp(6),
  ADD COLUMN IF NOT EXISTS rich_draft_updated_by varchar(120),
  ADD COLUMN IF NOT EXISTS rich_published_at timestamp(6),
  ADD COLUMN IF NOT EXISTS rich_published_by varchar(120);
ALTER TABLE about_page_versions DROP CONSTRAINT IF EXISTS about_page_versions_kind_check;
ALTER TABLE about_page_versions ADD CONSTRAINT about_page_versions_kind_check
  CHECK (kind IN (${KINDS.map((k) => `'${k}'`).join(", ")}));

-- Refuse a stale backup: the published documents must be the backed-up ones.
DO $guard$ BEGIN
  IF EXISTS (SELECT 1 FROM about_pages WHERE id = ${about.id} AND rich_draft_revision = 0
             AND (md5(coalesce(rich_body_ckb, '')) <> '${ckb.publishedMd5}'
               OR md5(coalesce(rich_body_kmr, '')) <> '${ku.publishedMd5}')) THEN
    RAISE EXCEPTION 'The published About documents changed since the backup. Take a new backup and re-run.';
  END IF;
END $guard$;

-- 2. The published documents, exactly as they are, become the first version.
INSERT INTO about_page_versions (about_id, kind, rich_body_ckb, rich_body_kmr, rich_published, created_by, created_at)
SELECT a.id, 'BASELINE', a.rich_body_ckb, a.rich_body_kmr, a.rich_published, 'MIGRATION', LOCALTIMESTAMP
  FROM about_pages a
 WHERE a.id = ${about.id} AND a.rich_draft_revision = 0
   AND NOT EXISTS (SELECT 1 FROM about_page_versions v WHERE v.about_id = a.id AND v.kind = 'BASELINE');

-- 3. The draft: the same documents as one Text section each.
UPDATE about_pages
   SET rich_draft_ckb = ${dollarQuote(drafts.ckb)},
       rich_draft_kmr = ${dollarQuote(drafts.ku)},
       rich_draft_revision = 1,
       rich_published_revision = 1,
       rich_draft_updated_at = LOCALTIMESTAMP,
       rich_draft_updated_by = 'MIGRATION'
 WHERE id = ${about.id} AND rich_draft_revision = 0;
COMMIT;
SELECT id, rich_published, rich_draft_revision, rich_published_revision,
       md5(rich_body_ckb) AS published_ckb_md5, md5(rich_body_kmr) AS published_kmr_md5,
       md5(rich_draft_ckb) AS draft_ckb_md5, md5(rich_draft_kmr) AS draft_kmr_md5
  FROM about_pages WHERE id = ${about.id};
SELECT id, kind, created_by, created_at FROM about_page_versions WHERE about_id = ${about.id} ORDER BY id;
`;
const rollbackSql = `-- Undo the draft migration. It never wrote what visitors see, so the public
-- page is unaffected either way.
\\set ON_ERROR_STOP on

-- Clears the draft (including edits made in the designer since — those are
-- still in about_page_versions as SAVE / AUTOSAVE rows). The designer then
-- starts from the published documents again.
UPDATE about_pages
   SET rich_draft_ckb = NULL, rich_draft_kmr = NULL,
       rich_draft_revision = 0, rich_published_revision = 0,
       rich_draft_updated_at = NULL, rich_draft_updated_by = NULL
 WHERE id = ${about.id};

-- The history is append-only, so the BASELINE row is kept. To remove it too:
-- DELETE FROM about_page_versions WHERE about_id = ${about.id} AND kind = 'BASELINE' AND created_by = 'MIGRATION';
-- The wider kind constraint is harmless for the previous backend and stays.
`;
writeFileSync(join(out, "migration.sql"), migrationSql);
writeFileSync(join(out, "rollback.sql"), rollbackSql);
console.log(
	`Wrote ${out}/migration.sql, rollback.sql, report.json, draft-ckb.html, draft-ku.html`,
);

// ── Apply / verify against the live database ───────────────────────────────
const remoteDir = `/opt/khi/backups/${basename(dir)}/draft-migration`;
const ssh = (command: string) =>
	execFileSync("ssh", ["-o", "BatchMode=yes", SERVER, command]).toString();

function readStored() {
	const sql =
		"select json_build_object('published', json_build_object('ckb', rich_body_ckb, 'ku', rich_body_kmr), 'draft', json_build_object('ckb', rich_draft_ckb, 'ku', rich_draft_kmr), 'revision', rich_draft_revision) from about_pages where id = " +
		about.id;
	const raw = execFileSync(
		"ssh",
		[
			"-o",
			"BatchMode=yes",
			SERVER,
			`docker exec -i khi-postgres-1 sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -X'`,
		],
		{ input: sql },
	).toString();
	return JSON.parse(raw) as {
		published: Record<Lang, string | null>;
		draft: Record<Lang, string | null>;
		revision: number;
	};
}

if (flag === "--apply") {
	ssh(`mkdir -p ${remoteDir}`);
	execFileSync("scp", [
		"-q",
		join(out, "migration.sql"),
		join(out, "rollback.sql"),
		join(out, "report.json"),
		`${SERVER}:${remoteDir}/`,
	]);
	console.log(
		ssh(
			`docker exec -i khi-postgres-1 sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -X' < ${remoteDir}/migration.sql`,
		),
	);
}

if (flag === "--apply" || flag === "--verify") {
	const stored = readStored();
	let ok = true;
	for (const c of checks) {
		const published = stored.published[c.lang] ?? "";
		const draft = stored.draft[c.lang];
		if (draft == null) {
			console.log(`${c.lang}: no draft stored (revision ${stored.revision})`);
			ok = false;
			continue;
		}
		const words = compareWords(htmlToWords(published), htmlToWords(draft));
		const sameRender = renderRichPage(draft) === renderRichPage(published);
		const publishedUnchanged = md5(published) === c.publishedMd5;
		console.log(
			`${c.lang} (stored): words ${words.ok ? "OK" : "MISMATCH"}, same public HTML ${sameRender ? "OK" : "DIFFERENT"}, published document unchanged ${publishedUnchanged ? "yes" : "NO"}, draft identical to generated ${draft === drafts[c.lang] ? "yes" : "no (edited since?)"}`,
		);
		if (!words.ok)
			console.log(
				"   first difference:",
				JSON.stringify(words.firstDifference),
			);
		ok &&= words.ok && sameRender && publishedUnchanged;
	}
	process.exit(ok ? 0 : 1);
}
