import {
	normalizeRichPage,
	renderRichPage,
} from "../../src/lib/rich-page/render";
import { sanitizeRichPageHtml } from "../../src/lib/rich-page/sanitize";
import {
	compareWords,
	htmlToWords,
	type WordDiff,
	wrapRichPageSections,
} from "../../src/rich-page/text";

/** What the dashboard would store for a published document: one Text section. */
export function toDraft(published: string): string {
	return normalizeRichPage(
		sanitizeRichPageHtml(wrapRichPageSections(published)),
	);
}

/** The document part of a rendered About page (`<article class="rc-doc">`). */
export function renderedDocument(page: string): string | null {
	const start = page.search(/<article\b[^>]*class="[^"]*\brc-doc\b/);
	if (start < 0) return null;
	let depth = 0;
	const tag = /<\/?article\b[^>]*>/gi;
	tag.lastIndex = start;
	for (let m = tag.exec(page); m; m = tag.exec(page)) {
		depth += m[0].startsWith("</") ? -1 : 1;
		if (depth === 0) return page.slice(start, m.index + m[0].length);
	}
	return null;
}

const attrsOf = (html: string, tag: string, names: string[]) =>
	JSON.stringify(
		[...html.matchAll(new RegExp(`<${tag}\\b[^>]*>`, "gi"))].map((m) =>
			names
				.map((n) => m[0].match(new RegExp(`\\s${n}="([^"]*)"`))?.[1] ?? "")
				.join("|"),
		),
	);

export type DraftCheck = {
	/** The public renderer gives byte-identical HTML for draft and published. */
	sameRender: boolean;
	words: WordDiff;
	images: boolean;
	links: boolean;
	/** Parsing and serializing the draft again changes nothing. */
	stable: boolean;
	/** Draft words vs the words of the live page's document, when given. */
	livePage: WordDiff | null;
};

export function checkDraft(
	published: string,
	draft: string,
	liveDocument: string | null = null,
): DraftCheck {
	return {
		sameRender: renderRichPage(draft) === renderRichPage(published),
		words: compareWords(htmlToWords(published), htmlToWords(draft)),
		images:
			attrsOf(published, "img", ["src", "alt"]) ===
			attrsOf(draft, "img", ["src", "alt"]),
		links:
			attrsOf(published, "a", ["href", "target"]) ===
			attrsOf(draft, "a", ["href", "target"]),
		stable: normalizeRichPage(draft) === draft,
		livePage: liveDocument
			? compareWords(htmlToWords(liveDocument), htmlToWords(draft))
			: null,
	};
}

export const draftCheckPassed = (c: DraftCheck) =>
	c.sameRender &&
	c.words.ok &&
	c.images &&
	c.links &&
	c.stable &&
	(c.livePage === null || c.livePage.ok);
