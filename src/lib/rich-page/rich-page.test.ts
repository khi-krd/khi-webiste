import type { JSONContent } from "@tiptap/core";
import { generateHTML } from "@tiptap/html/server";
import { describe, expect, it } from "vitest";
import { renderRichPage } from "@/lib/rich-page/render";
import { sanitizeRichPageHtml } from "@/lib/rich-page/sanitize";
import {
	createRichPageExtensions,
	IMAGE_LAYOUTS,
	parseVideoUrl,
} from "@/rich-page/schema";
import { excerpt, firstImageSrc, htmlToWords } from "@/rich-page/text";

const extensions = createRichPageExtensions();
/** The editor stores `editor.getHTML()` — the schema's serialization. */
const editorHtml = (content: JSONContent[]) =>
	generateHTML({ type: "doc", content }, extensions);

const SECTION_OPEN =
	'<section class="rc-sec" data-kind="text" data-width="reading" data-pad-top="m" data-pad-bot="m" data-bg="none" style="--pt: 3rem; --pb: 3rem;"><div class="rc-sec-body">';
const SECTION_CLOSE = "</div></section>";
/** renderRichPage output with the auto-wrap section stripped off. */
const bodyHtml = (html: string) => {
	const out = renderRichPage(html);
	return out.startsWith(SECTION_OPEN) && out.endsWith(SECTION_CLOSE)
		? out.slice(SECTION_OPEN.length, -SECTION_CLOSE.length)
		: out;
};

const img = (attrs: Record<string, unknown>): JSONContent => ({
	type: "pageImage",
	attrs: { src: "https://cdn.test/a.jpg", alt: "A", ...attrs },
});
const para = (...content: JSONContent[]): JSONContent => ({
	type: "paragraph",
	content,
});
const text = (value: string): JSONContent => ({ type: "text", text: value });

describe("rich page sanitization", () => {
	it("removes scripts, event handlers and javascript: links but keeps the text", () => {
		const out = bodyHtml(
			'<p onclick="steal()">Hello <a href="javascript:alert(1)">link</a></p><script>alert(1)</script><img src="x" onerror="alert(1)">',
		);
		expect(out).toBe("<p>Hello link</p>");
	});

	it("drops iframes from unapproved hosts", () => {
		expect(
			bodyHtml('<iframe src="https://evil.test/x"></iframe><p>a</p>'),
		).toBe("<p>a</p>");
		expect(
			sanitizeRichPageHtml('<iframe src="https://evil.test/x"></iframe>'),
		).not.toContain("evil");
	});

	it("rebuilds image style from validated numbers only", () => {
		const out = renderRichPage(
			'<p><span class="rc-img" data-layout="front" data-width="900" data-x="12" data-y="abc" style="position:fixed;--w:5000%"><img src="https://cdn.test/a.jpg" alt="A"></span>t</p>',
		);
		expect(out).toContain('style="--w: 100%; --x: 12%; --y: 0%;"');
		expect(out).not.toContain("position");
	});

	it("drops free inline styles and unknown classes", () => {
		const out = bodyHtml(
			'<p class="x" style="text-align: center; position: absolute; color: red">a</p>',
		);
		expect(out).toBe('<p style="text-align: center;">a</p>');
	});

	it("forces rel=noopener on new-tab links", () => {
		expect(
			bodyHtml('<p><a href="https://khi.krd" target="_blank">k</a></p>'),
		).toBe(
			'<p><a href="https://khi.krd" target="_blank" rel="noopener noreferrer">k</a></p>',
		);
	});
});

describe("image layouts", () => {
	it.each(
		IMAGE_LAYOUTS,
	)("renders the %s layout from its stored attributes", (layout) => {
		const html = editorHtml([
			para(img({ layout, width: 40, x: 10, y: 20, opacity: 80 }), text("t")),
		]);
		const out = renderRichPage(html);
		expect(out).toContain(`data-layout="${layout}"`);
		expect(out).toContain('data-width="40"');
		const free = layout === "behind" || layout === "front";
		expect(out.includes('data-x="10"')).toBe(free);
		// Behind-text images are capped at 50% opacity.
		expect(out).toContain(layout === "behind" ? "--o: 0.5;" : "--o: 0.8;");
	});

	it("aligns top-and-bottom images and remembers mobile, corners and decorative", () => {
		const out = renderRichPage(
			editorHtml([
				para(
					img({
						layout: "block",
						align: "right",
						rounded: true,
						mobile: "keep",
						decorative: true,
						caption: "Cap",
					}),
				),
			]),
		);
		expect(out).toContain(
			'data-layout="block" data-align="right" data-width="100" data-rounded="true" data-mobile="keep" data-decorative="true"',
		);
		expect(out).toContain('alt=""'); // decorative → empty alt
		expect(out).toContain('<span class="rc-img-cap">Cap</span>');
	});

	it("lazy-loads every image except the first", () => {
		const out = renderRichPage(
			editorHtml([
				para(img({}), text("a"), img({ src: "https://cdn.test/b.jpg" })),
			]),
		);
		expect(out.match(/loading="eager" fetchpriority="high"/g)).toHaveLength(1);
		expect(out.match(/loading="lazy"/g)).toHaveLength(1);
	});
});

describe("cards", () => {
	const cards: JSONContent = {
		type: "cardGroup",
		attrs: { columns: 2, image: "side", variant: "shadow", ratio: "16:9" },
		content: [
			{
				type: "card",
				attrs: {
					src: "https://cdn.test/c.jpg",
					alt: "C",
					href: "/services#4",
					newTab: true,
					naturalWidth: 800,
					naturalHeight: 450,
				},
				content: [
					{ type: "cardTitle", content: [text("Title")] },
					{
						type: "cardText",
						content: [
							{ type: "text", text: "bold", marks: [{ type: "bold" }] },
							text(" plain"),
						],
					},
				],
			},
			{
				type: "card",
				attrs: {},
				content: [{ type: "cardTitle" }, { type: "cardText" }],
			},
		],
	};

	it("renders settings, image, text marks and a whole-card link", () => {
		const out = renderRichPage(editorHtml([cards]));
		expect(out).toContain(
			'<div class="rc-cards" data-columns="2" data-image="side" data-variant="shadow" data-ratio="16:9">',
		);
		expect(out).toContain(
			'<img src="https://cdn.test/c.jpg" alt="C" width="800" height="450"',
		);
		expect(out).toContain('<h3 class="rc-card-title">Title</h3>');
		expect(out).toContain(
			'<p class="rc-card-text"><strong>bold</strong> plain</p>',
		);
		expect(out).toContain(
			'<a class="rc-card-link" href="/services#4" target="_blank" rel="noopener noreferrer" aria-label="Title"></a>',
		);
		// A card without image or link renders neither.
		expect(out).toContain(
			'<article class="rc-card"><div class="rc-card-body"><h3 class="rc-card-title"></h3><p class="rc-card-text"></p></div></article>',
		);
	});

	it("refuses unsafe card links and clamps columns", () => {
		const out = renderRichPage(
			'<div class="rc-cards" data-columns="12"><article class="rc-card"><div class="rc-card-body"><h3 class="rc-card-title">T</h3><p class="rc-card-text">D</p></div><a class="rc-card-link" href="javascript:alert(1)"></a></article></div>',
		);
		expect(out).toContain('data-columns="4"');
		expect(out).not.toContain("rc-card-link");
		expect(out).not.toContain("javascript");
	});
});

describe("video embeds", () => {
	it("accepts YouTube and Vimeo only", () => {
		expect(parseVideoUrl("https://youtu.be/LFo3Zt6RAzU?si=x")).toEqual({
			provider: "youtube",
			id: "LFo3Zt6RAzU",
		});
		expect(
			parseVideoUrl("https://www.youtube.com/watch?v=LFo3Zt6RAzU"),
		).toEqual({ provider: "youtube", id: "LFo3Zt6RAzU" });
		expect(parseVideoUrl("https://vimeo.com/123456789")).toEqual({
			provider: "vimeo",
			id: "123456789",
		});
		expect(parseVideoUrl("https://evil.test/watch?v=LFo3Zt6RAzU")).toBeNull();
		expect(parseVideoUrl("javascript:alert(1)")).toBeNull();
	});

	it("renders a lazy 16:9 player from the validated id", () => {
		const out = bodyHtml(
			editorHtml([
				{ type: "videoEmbed", attrs: { provider: "vimeo", id: "123456789" } },
			]),
		);
		expect(out).toBe(
			'<div class="rc-video" data-provider="vimeo" data-id="123456789"><iframe src="https://player.vimeo.com/video/123456789" title="Vimeo" loading="lazy" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen="true" referrerpolicy="strict-origin-when-cross-origin"></iframe></div>',
		);
	});
});

describe("sections", () => {
	it("serializes a section's settings through the editor", () => {
		const html = editorHtml([
			{
				type: "pageSection",
				attrs: {
					width: "wide",
					padTop: "l",
					bg: "color",
					bgColor: "#112233",
					anchor: "team",
					hide: ["mobile"],
					minH: 40,
				},
				content: [para(text("inside"))],
			},
		]);
		const out = renderRichPage(html);
		expect(out).toContain('data-width="wide"');
		expect(out).toContain('data-pad-top="l"');
		expect(out).toContain('data-bg="color"');
		expect(out).toContain('data-bg-color="#112233"');
		expect(out).toContain('id="team"');
		expect(out).toContain('data-hide="mobile"');
		expect(out).toContain("--minh: 40vh");
		expect(out).toContain("<p>inside</p>");
	});

	it("rebuilds section style from validated data attributes only", () => {
		const out = renderRichPage(
			'<section class="rc-sec evil" data-bg="color" data-bg-color="red;position:fixed" style="position:fixed;inset:0" onclick="x()"><div class="rc-sec-body"><p>a</p></div></section>',
		);
		expect(out).toContain('class="rc-sec"');
		expect(out).toContain('data-bg="color"');
		expect(out).not.toContain("data-bg-color");
		expect(out).not.toContain("position:fixed");
		expect(out).not.toContain("onclick");
		expect(out).not.toContain("evil");
	});

	it("clamps the image overlay opacity to 90%", () => {
		const out = renderRichPage(
			'<section class="rc-sec" data-bg="image" data-bg-image="https://cdn.test/bg.jpg" data-bg-overlay="#000000" data-bg-opacity="200"><div class="rc-sec-body"><p>a</p></div></section>',
		);
		expect(out).toContain('data-bg-opacity="90"');
		expect(out).toContain('data-bg-overlay="#000000"');
	});

	it("keeps several sections and their order", () => {
		const out = renderRichPage(
			editorHtml([
				{ type: "pageSection", attrs: {}, content: [para(text("one"))] },
				{
					type: "pageSection",
					attrs: { bg: "site" },
					content: [para(text("two"))],
				},
			]),
		);
		expect(out.match(/<section class="rc-sec"/g)).toHaveLength(2);
		expect(out.indexOf("one")).toBeLessThan(out.indexOf("two"));
		expect(out).toContain('data-bg="site"');
	});
});

describe("editor and website render the same", () => {
	const everything: JSONContent[] = [
		{
			type: "heading",
			attrs: { level: 2, textAlign: "center" },
			content: [text("H2")],
		},
		{ type: "heading", attrs: { level: 3 }, content: [text("H3")] },
		para(
			text("Plain "),
			{ type: "text", text: "bold", marks: [{ type: "bold" }] },
			text(" "),
			{ type: "text", text: "italic", marks: [{ type: "italic" }] },
			text(" "),
			{ type: "text", text: "under", marks: [{ type: "underline" }] },
			text(" "),
			{
				type: "text",
				text: "link",
				marks: [
					{
						type: "link",
						attrs: { href: "https://khi.krd", target: "_blank" },
					},
				],
			},
			{ type: "hardBreak" },
			{
				type: "text",
				text: "18px",
				marks: [{ type: "textStyle", attrs: { fontSize: "18px" } }],
			},
		),
		...IMAGE_LAYOUTS.map((layout) =>
			para(img({ layout, width: 30, x: 5, y: 5 }), text(layout)),
		),
		{
			type: "bulletList",
			content: [{ type: "listItem", content: [para(text("one"))] }],
		},
		{
			type: "orderedList",
			attrs: { start: 1 },
			content: [{ type: "listItem", content: [para(text("two"))] }],
		},
		{ type: "blockquote", content: [para(text("quote"))] },
		{ type: "horizontalRule" },
		{ type: "videoEmbed", attrs: { provider: "youtube", id: "LFo3Zt6RAzU" } },
		{
			type: "cardGroup",
			attrs: { columns: 4 },
			content: [
				{
					type: "card",
					attrs: { src: "https://cdn.test/c.jpg", alt: "C", href: "/x" },
					content: [
						{ type: "cardTitle", content: [text("T")] },
						{ type: "cardText", content: [text("D")] },
					],
				},
			],
		},
	];

	it("serves the editor's HTML unchanged (only the first image loads eagerly)", () => {
		const stored = editorHtml([
			{ type: "pageSection", attrs: {}, content: everything },
		]);
		const served = renderRichPage(stored).replace(
			' loading="eager" fetchpriority="high"',
			' loading="lazy"',
		);
		expect(served).toBe(stored);
	});

	it("keeps the old editor's content readable inside a default section", () => {
		const legacy =
			'<p>هونەرمەند"<span style="font-size: 18px;"><strong>مەزهەر خالقی</strong></span>"یەوە</p><p></p>';
		expect(renderRichPage(legacy)).toBe(
			`${SECTION_OPEN}${legacy}${SECTION_CLOSE}`,
		);
	});
});

describe("text helpers", () => {
	it("joins inline marks without splitting words and splits blocks", () => {
		expect(
			htmlToWords(
				'<p>هونەرمەند"<span><strong>مەزهەر</strong></span>"</p><p>Next</p>',
			),
		).toEqual(['هونەرمەند"مەزهەر"', "Next"]);
	});

	it("makes a ~155 character meta description at a word boundary", () => {
		const long = `<p>${"word ".repeat(60)}</p>`;
		const out = excerpt(long);
		expect(out.length).toBeLessThanOrEqual(156);
		expect(out.endsWith("…")).toBe(true);
		expect(excerpt("<p>short</p>")).toBe("short");
	});

	it("finds the first image for Open Graph", () => {
		expect(firstImageSrc('<p>x</p><img src="https://a/b.jpg&amp;x">')).toBe(
			"https://a/b.jpg&x",
		);
	});
});
