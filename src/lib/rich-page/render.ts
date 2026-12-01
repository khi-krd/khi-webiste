import { generateHTML, generateJSON } from "@tiptap/html/server";
import { Window } from "happy-dom";
import { sanitizeRichPageHtml } from "@/lib/rich-page/sanitize";
import { createRichPageExtensions } from "@/rich-page/schema";
import { wrapRichPageSections } from "@/rich-page/text";

const extensions = createRichPageExtensions();

/** Small memo: generateMetadata and the page render the same body. */
const cache = new Map<string, string>();
const CACHE_LIMIT = 16;

/**
 * Stored About rich-page HTML → the HTML the public page shows.
 *
 *  1. allow-list sanitize (scripts, handlers, foreign frames, free styles go)
 *  2. parse with the dashboard editor's own schema and serialize it again, so
 *     the page is built from exactly the nodes and marks the editor has
 *  3. the first image loads eagerly; every other image stays lazy
 */
export function renderRichPage(html: string | null | undefined): string {
	const input = html?.trim() ?? "";
	if (!input) return "";
	const hit = cache.get(input);
	if (hit !== undefined) return hit;

	const json = generateJSON(
		sanitizeRichPageHtml(wrapRichPageSections(input)),
		extensions,
	);
	const output = eagerFirstImage(enrichTables(generateHTML(json, extensions)));

	if (cache.size >= CACHE_LIMIT) {
		cache.delete(cache.keys().next().value as string);
	}
	cache.set(input, output);
	return output;
}

/** Parse + serialize only — what the editor itself would store for `html`. */
export function normalizeRichPage(html: string): string {
	return generateHTML(generateJSON(html, extensions), extensions);
}

function eagerFirstImage(html: string): string {
	return html.replace(
		/(<img\b[^>]*?)\sloading="lazy"/i,
		'$1 loading="eager" fetchpriority="high"',
	);
}

/**
 * Semantic passes the stored markup can't carry (the editor's table rows are
 * always flat <tr> children):
 *  - a first row made entirely of <th> becomes <thead> with scope="col";
 *    <th> cells elsewhere become scope="row" headers.
 *  - "stack" mobile tables get data-label on every cell from its column's
 *    header text, so the stacked cards can show "label: value" pairs.
 */
export function enrichTables(html: string): string {
	if (!html.includes("<table")) return html;
	const window = new Window();
	const doc = new window.DOMParser().parseFromString(
		`<body>${html}</body>`,
		"text/html",
	);
	for (const figure of doc.querySelectorAll("figure.rc-table")) {
		const table = figure.querySelector(":scope > table");
		if (!table) continue;
		const tbody = table.querySelector(":scope > tbody") ?? table;
		const rows = [...tbody.querySelectorAll(":scope > tr")];
		const first = rows[0];
		if (
			first &&
			first.childElementCount > 0 &&
			[...first.children].every((c) => c.tagName === "TH")
		) {
			const thead = doc.createElement("thead");
			for (const th of first.querySelectorAll("th")) {
				th.setAttribute("scope", "col");
			}
			thead.appendChild(first);
			table.insertBefore(thead, tbody);
		}
		// Remaining <th> cells inside the body label their row.
		for (const th of tbody.querySelectorAll("th")) {
			th.setAttribute("scope", "row");
		}
		if (figure.getAttribute("data-mobile") === "stack") {
			const headers = [...(table.querySelectorAll("thead th") ?? [])].map(
				(th) => th.textContent?.trim() ?? "",
			);
			for (const row of tbody.querySelectorAll(":scope > tr")) {
				[...row.children].forEach((cell, i) => {
					if (headers[i]) cell.setAttribute("data-label", headers[i]);
				});
			}
		}
	}
	return doc.body.innerHTML;
}
