import { generateHTML, generateJSON } from "@tiptap/html/server";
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
	const output = eagerFirstImage(generateHTML(json, extensions));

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
