/**
 * About → rich page migration (non-destructive, idempotent).
 *
 *   pnpm tsx scripts/about-rich-page/migrate.mts <backup-dir>            # dry run
 *   pnpm tsx scripts/about-rich-page/migrate.mts <backup-dir> --apply    # write
 *   pnpm tsx scripts/about-rich-page/migrate.mts <backup-dir> --verify   # re-check DB
 *
 * <backup-dir> is a folder made by about-backup.sh (JSON exports + images).
 * The migration is built FROM that backup, so what is migrated is exactly what
 * was backed up.
 *
 * Dry run writes into <backup-dir>/migration/:
 *   migration.sql   adds rich_body_ckb / rich_body_kmr / rich_published (if
 *                   missing) and fills the new columns ONLY where they are
 *                   still NULL — old columns are never touched, re-running
 *                   changes nothing
 *   rollback.sql    soft (unpublish) and full (clear the new columns) undo
 *   report.json     word-by-word, image and link comparison per language
 *   preview-*.html  the generated documents
 * and exits non-zero if any language lost, added or reordered a word.
 *
 * --apply copies migration.sql to the server and runs it in one transaction.
 * --verify reads the stored documents back and re-runs every check.
 */

import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import sharp from "sharp";
import { compareWords, htmlToWords } from "../../src/rich-page/text";
import {
	type BuiltLanguage,
	buildLanguage,
	type Lang,
	type LegacyInput,
} from "./build.mjs";
import { normalizeRichPage } from "./normalize.mjs";

const SERVER = process.env.KHI_SERVER ?? "root@178.105.80.251";
const [dirArg, flag] = process.argv.slice(2);
if (!dirArg) {
	console.error("usage: migrate.mts <backup-dir> [--apply|--verify]");
	process.exit(2);
}
const dir = resolve(dirArg);
const out = join(dir, "migration");
mkdirSync(out, { recursive: true });

const readJson = <T,>(name: string): T =>
	JSON.parse(readFileSync(join(dir, name), "utf8")) as T;

// ── Load the backup ─────────────────────────────────────────────────────────
const abouts = readJson<LegacyInput["about"][]>("about_pages.json");
if (abouts.length !== 1) {
	console.error(
		`Expected exactly one about_pages row, found ${abouts.length}. Stopping — ask before migrating.`,
	);
	process.exit(3);
}
const about = abouts[0];
const settings =
	readJson<{ about_logo_url: string | null; logo_url: string | null }[]>(
		"site_settings.json",
	)[0];

function flatten(
	obj: Record<string, unknown>,
	prefix = "",
	acc: Record<string, string> = {},
) {
	for (const [k, v] of Object.entries(obj)) {
		const key = prefix ? `${prefix}.${k}` : k;
		if (v && typeof v === "object")
			flatten(v as Record<string, unknown>, key, acc);
		else if (typeof v === "string") acc[key] = v;
	}
	return acc;
}
const repoRoot = resolve(import.meta.dirname, "../..");
function effectiveTexts(lang: Lang): Record<string, string> {
	// Same precedence as src/i18n/request.ts: bundled JSON, then DB text-blocks.
	const bundled = flatten(
		JSON.parse(readFileSync(join(repoRoot, `messages/${lang}.json`), "utf8")),
	);
	const db = readJson<Record<string, string>>(`text-blocks-${lang}.json`);
	return { ...bundled, ...db };
}

async function imageSizes(urls: string[]) {
	const sizes: LegacyInput["imageSizes"] = {};
	for (const url of urls) {
		const file = join(dir, "images", basename(new URL(url).pathname));
		if (!existsSync(file)) {
			console.warn(`  ! no local copy of ${url} — width/height left unset`);
			continue;
		}
		const meta = await sharp(file).metadata();
		if (meta.width && meta.height)
			sizes[url] = { width: meta.width, height: meta.height };
	}
	return sizes;
}

const team: LegacyInput["team"] = readJson("team_members.json");
const partners: LegacyInput["partners"] = readJson("partners.json");
const logoUrl =
	settings?.about_logo_url?.trim() || settings?.logo_url?.trim() || null;
const allUrls = [
	logoUrl,
	about.founder_image_url,
	...team.map((m) => m.image_url),
	...partners.map((p) => p.logo_url),
].filter((u): u is string => !!u?.trim());

const input: LegacyInput = {
	about,
	team,
	partners,
	logoUrl,
	texts: { ckb: effectiveTexts("ckb"), ku: effectiveTexts("ku") },
	imageSizes: await imageSizes(allUrls),
};

// ── Build + verify ──────────────────────────────────────────────────────────
type Check = {
	lang: Lang;
	words: ReturnType<typeof compareWords>;
	images: boolean;
	links: boolean;
	idempotent: boolean;
};
function verify(
	lang: Lang,
	html: string,
	built: ReturnType<typeof buildLanguage>,
): Check {
	const actualImages = [...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map(
		(m) => m[1].replace(/&amp;/g, "&"),
	);
	const actualLinks = [
		...html.matchAll(/<a class="rc-card-link" href="([^"]+)"/g),
	].map((m) => m[1].replace(/&amp;/g, "&"));
	return {
		lang,
		words: compareWords(built.expectedWords, htmlToWords(html)),
		images:
			JSON.stringify(actualImages) === JSON.stringify(built.expectedImages),
		links: JSON.stringify(actualLinks) === JSON.stringify(built.expectedLinks),
		idempotent: normalizeRichPage(html) === html,
	};
}
const passed = (c: Check) => c.words.ok && c.images && c.links && c.idempotent;

const built: Record<Lang, BuiltLanguage> = {
	ckb: buildLanguage(input, "ckb"),
	ku: buildLanguage(input, "ku"),
};
const checks = (["ckb", "ku"] as const).map((lang) =>
	verify(lang, built[lang].html, built[lang]),
);

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const report = {
	backup: dir,
	aboutId: about.id,
	languages: checks.map((c) => ({
		...c,
		column: c.lang === "ckb" ? "rich_body_ckb" : "rich_body_kmr",
		sha256: sha(built[c.lang].html),
		images: {
			ok: c.images,
			expected: built[c.lang].expectedImages,
			actual: built[c.lang].actualImages,
		},
		links: {
			ok: c.links,
			expected: built[c.lang].expectedLinks,
			actual: built[c.lang].actualLinks,
		},
	})),
	notCopied: [
		"About.partners.more ('زیاتر' / 'Zêdetir') — the per-card button label; the whole card is now the link. The label itself is unchanged in the translation files.",
		"Hero (title, poster, video) — unchanged; it stays its own section above the document.",
	],
};
writeFileSync(join(out, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
for (const lang of ["ckb", "ku"] as const) {
	writeFileSync(join(out, `preview-${lang}.html`), built[lang].html);
}

for (const c of checks) {
	const w = c.words;
	console.log(
		`${c.lang}: words ${w.ok ? "OK" : "MISMATCH"} (${w.expectedCount} expected / ${w.actualCount} in document), images ${c.images ? "OK" : "MISMATCH"}, links ${c.links ? "OK" : "MISMATCH"}, schema round-trip ${c.idempotent ? "OK" : "CHANGED"}`,
	);
	if (!w.ok)
		console.log("   first difference:", JSON.stringify(w.firstDifference));
}
if (!checks.every(passed)) {
	console.error("Verification failed — nothing written to the database.");
	process.exit(1);
}

// ── SQL ────────────────────────────────────────────────────────────────────
function dollarQuote(text: string): string {
	let tag: string;
	do tag = `rc_${randomBytes(6).toString("hex")}`;
	while (text.includes(`$${tag}$`));
	return `$${tag}$${text}$${tag}$`;
}
const migrationSql = `-- About → rich page migration. Generated ${new Date().toISOString()} from ${dir}
-- Non-destructive: old columns are never written; new columns are filled only
-- while still NULL, so running this twice changes nothing the second time.
\\set ON_ERROR_STOP on
BEGIN;
ALTER TABLE about_pages ADD COLUMN IF NOT EXISTS rich_body_ckb text;
ALTER TABLE about_pages ADD COLUMN IF NOT EXISTS rich_body_kmr text;
ALTER TABLE about_pages ADD COLUMN IF NOT EXISTS rich_published boolean NOT NULL DEFAULT false;
UPDATE about_pages SET rich_body_ckb = ${dollarQuote(built.ckb.html)}
 WHERE id = ${about.id} AND rich_body_ckb IS NULL;
UPDATE about_pages SET rich_body_kmr = ${dollarQuote(built.ku.html)}
 WHERE id = ${about.id} AND rich_body_kmr IS NULL;
COMMIT;
SELECT id, rich_published, length(rich_body_ckb) AS ckb_chars, length(rich_body_kmr) AS kmr_chars,
       md5(rich_body_ckb) AS ckb_md5, md5(rich_body_kmr) AS kmr_md5 FROM about_pages WHERE id = ${about.id};
`;
const rollbackSql = `-- Rollback for the About rich page. Old columns were never changed, so the
-- old About page comes back exactly as it was.
\\set ON_ERROR_STOP on

-- 1) Soft rollback (instant): the website shows the old page again; the rich
--    documents are kept for later.
UPDATE about_pages SET rich_published = false WHERE id = ${about.id};

-- 2) Full rollback: also remove the migrated documents (and any edits made to
--    them since). Uncomment to run. Re-running migration.sql recreates them
--    from the old columns.
-- UPDATE about_pages SET rich_body_ckb = NULL, rich_body_kmr = NULL, rich_published = false WHERE id = ${about.id};
`;
writeFileSync(join(out, "migration.sql"), migrationSql);
writeFileSync(join(out, "rollback.sql"), rollbackSql);
console.log(
	`Wrote ${out}/migration.sql, rollback.sql, report.json, preview-ckb.html, preview-ku.html`,
);

// ── Apply / verify against the live database ───────────────────────────────
const remoteDir = `/opt/khi/backups/${basename(dir)}/migration`;
const psql = (sqlFile: string) =>
	execFileSync("ssh", [
		"-o",
		"BatchMode=yes",
		SERVER,
		`docker exec -i khi-postgres-1 sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -X' < ${sqlFile}`,
	]).toString();

function readStored(): Record<Lang, string | null> {
	const raw = execFileSync("ssh", [
		"-o",
		"BatchMode=yes",
		SERVER,
		`docker exec -i khi-postgres-1 sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -X -c "select json_build_object(chr(99)||chr(107)||chr(98), rich_body_ckb, chr(107)||chr(117), rich_body_kmr) from about_pages where id = ${about.id}"'`,
	]).toString();
	return JSON.parse(raw) as Record<Lang, string | null>;
}

if (flag === "--apply") {
	execFileSync("ssh", ["-o", "BatchMode=yes", SERVER, `mkdir -p ${remoteDir}`]);
	execFileSync("scp", [
		"-q",
		join(out, "migration.sql"),
		join(out, "rollback.sql"),
		join(out, "report.json"),
		`${SERVER}:${remoteDir}/`,
	]);
	console.log(psql(`${remoteDir}/migration.sql`));
}

if (flag === "--apply" || flag === "--verify") {
	const stored = readStored();
	let ok = true;
	for (const lang of ["ckb", "ku"] as const) {
		const html = stored[lang];
		if (!html) {
			console.log(`${lang}: no rich document stored`);
			ok = false;
			continue;
		}
		const c = verify(lang, html, built[lang]);
		const same = html === built[lang].html;
		console.log(
			`${lang} (stored): words ${c.words.ok ? "OK" : "MISMATCH"}, images ${c.images ? "OK" : "MISMATCH"}, links ${c.links ? "OK" : "MISMATCH"}, identical to generated: ${same ? "yes" : "no (edited since?)"}`,
		);
		if (!c.words.ok)
			console.log(
				"   first difference:",
				JSON.stringify(c.words.firstDifference),
			);
		ok &&= passed(c);
	}
	process.exit(ok ? 0 : 1);
}
