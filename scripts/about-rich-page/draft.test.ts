import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { htmlToWords } from "../../src/rich-page/text";
import { buildLanguage, type LegacyInput } from "./build.mjs";
import {
	checkDraft,
	draftCheckPassed,
	renderedDocument,
	toDraft,
} from "./draft.mjs";

const input = JSON.parse(
	readFileSync(
		join(import.meta.dirname, "__fixtures__", "legacy-about.json"),
		"utf8",
	),
) as LegacyInput;

/** Every layout, cards with links, a video, formatting — a flat (pre-section) document. */
const KITCHEN_SINK = [
	'<h2 style="text-align: center">Title <strong>bold</strong></h2>',
	'<p>Intro <a href="https://example.org" target="_blank" rel="noopener noreferrer">link</a> text.</p>',
	...["inline", "left", "right", "block", "behind", "front"].map(
		(layout, i) =>
			`<p><span class="rc-img" data-layout="${layout}" data-width="${30 + i}"${layout === "block" ? ' data-align="center"' : ""}${layout === "behind" || layout === "front" ? ' data-x="10" data-y="20"' : ""}><img src="https://cdn.example.org/${layout}.jpg" alt="${layout} photo" width="800" height="600"></span>Paragraph ${i} beside the ${layout} image.</p>`,
	),
	"<ul><li><p>one</p></li><li><p>two</p></li></ul><blockquote><p>quote</p></blockquote><hr>",
	'<div class="rc-cards" data-columns="3" data-image="top" data-variant="border" data-ratio="4:3"><article class="rc-card"><div class="rc-card-media"><img src="https://cdn.example.org/c.jpg" alt="card"></div><div class="rc-card-body"><h3 class="rc-card-title">Card</h3><p class="rc-card-text">Text <em>it</em></p></div><a class="rc-card-link" href="https://example.org/p" aria-label="Card"></a></article></div>',
	'<div class="rc-video" data-provider="youtube" data-id="dQw4w9WgXcQ"><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"></iframe></div>',
	"<p>The end.</p>",
].join("");

describe("draft migration: published document → one Text section", () => {
	it.each([
		"ckb",
		"ku",
	] as const)("keeps every word, image and link of the migrated About page (%s)", (lang) => {
		const published = buildLanguage(input, lang).html;
		const draft = toDraft(published);

		expect(draft.startsWith('<section class="rc-sec" data-kind="text"')).toBe(
			true,
		);
		expect(draft.match(/<section\b/g)).toHaveLength(1);
		const check = checkDraft(published, draft);
		expect(check.words.ok).toBe(true);
		expect(check).toMatchObject({
			sameRender: true,
			images: true,
			links: true,
			stable: true,
		});
		expect(draftCheckPassed(check)).toBe(true);
	});

	it("keeps all layouts, cards, links and videos — and the public page renders identically", () => {
		const draft = toDraft(KITCHEN_SINK);
		const check = checkDraft(KITCHEN_SINK, draft);

		expect(check).toMatchObject({
			sameRender: true,
			images: true,
			links: true,
			stable: true,
		});
		expect(check.words.ok).toBe(true);
		expect(htmlToWords(draft)).toContain("beside");
	});

	it("leaves an already sectioned document as it is", () => {
		const once = toDraft(KITCHEN_SINK);
		expect(toDraft(once)).toBe(once);
	});

	it("reports a lost word", () => {
		const draft = toDraft("<p>one two three</p>").replace("two ", "");
		const check = checkDraft("<p>one two three</p>", draft);

		expect(check.words.ok).toBe(false);
		expect(draftCheckPassed(check)).toBe(false);
	});

	it("compares against the document of a rendered page", () => {
		const page = `<html><body><h1>Hero</h1><section class="rc-viewport"><article class="rc-doc" lang="ku" dir="ltr"><p>one <strong>two</strong></p><article class="rc-card"><p>three</p></article></article></section><footer>Footer</footer></body></html>`;
		const doc = renderedDocument(page);

		expect(htmlToWords(doc)).toEqual(["one", "two", "three"]);
		expect(
			checkDraft("<p>one two three</p>", toDraft("<p>one two three</p>"), doc)
				.livePage?.ok,
		).toBe(true);
		expect(renderedDocument("<p>no document</p>")).toBeNull();
	});
});
