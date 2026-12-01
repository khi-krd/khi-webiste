#!/usr/bin/env node
/**
 * Refresh src/rich-page/MANIFEST.json and copy the shared rich-page folder to
 * the dashboard (../khi-dashboard/lib/rich-page, or $DASHBOARD_DIR).
 *
 *   node scripts/sync-rich-page.mjs           # write manifest + copy
 *   node scripts/sync-rich-page.mjs --check   # exit 1 if anything drifted
 *
 * Both repos run src|lib/rich-page/manifest.test.ts, which fails when a file
 * no longer matches the manifest — so the editor and the website can only
 * ship the same schema and stylesheet.
 */
import { createHash } from "node:crypto";
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "src/rich-page");
const target = resolve(
	process.env.DASHBOARD_DIR ?? join(root, "../khi-dashboard"),
	"lib/rich-page",
);
const check = process.argv.includes("--check");

const files = readdirSync(source)
	.filter((name) => name !== "MANIFEST.json")
	.sort();
const sha = (path) =>
	createHash("sha256").update(readFileSync(path)).digest("hex");
const manifest = `${JSON.stringify(
	Object.fromEntries(files.map((name) => [name, sha(join(source, name))])),
	null,
	"\t",
)}\n`;

const manifestPath = join(source, "MANIFEST.json");
const drift = [];
if (
	!existsSync(manifestPath) ||
	readFileSync(manifestPath, "utf8") !== manifest
) {
	drift.push("src/rich-page/MANIFEST.json");
}
if (existsSync(dirname(target))) {
	for (const name of [...files, "MANIFEST.json"]) {
		const copy = join(target, name);
		const original = name === "MANIFEST.json" ? null : join(source, name);
		const want = original ? readFileSync(original) : Buffer.from(manifest);
		if (!existsSync(copy) || !readFileSync(copy).equals(want)) {
			drift.push(copy);
		}
	}
}

if (check) {
	if (drift.length) {
		console.error(`rich-page out of sync:\n  ${drift.join("\n  ")}`);
		process.exit(1);
	}
	console.log("rich-page in sync");
	process.exit(0);
}

writeFileSync(manifestPath, manifest);
if (existsSync(dirname(target))) {
	mkdirSync(target, { recursive: true });
	for (const name of files)
		copyFileSync(join(source, name), join(target, name));
	writeFileSync(join(target, "MANIFEST.json"), manifest);
	console.log(`synced ${files.length} files → ${target}`);
} else {
	console.log(`manifest written; dashboard not found at ${dirname(target)}`);
}
