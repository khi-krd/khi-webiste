import sanitizeHtmlLib from "sanitize-html";
import {
	imageStyle,
	isSafeHref,
	normalizeImageAttrs,
} from "@/rich-page/schema";

/**
 * Allow-list for About rich-page HTML — exactly the tags, classes and data
 * attributes the shared schema (src/rich-page/schema.ts) emits, plus the
 * plain formatting tags pasted content may still carry (the schema turns
 * those into its own nodes or drops them, keeping the text).
 *
 * This runs BEFORE the schema re-parse in `renderRichPage`; the backend runs
 * the same rules on save (RichPageSanitizer.java). No free inline style
 * survives: `.rc-img` style is rebuilt from validated numbers, and the only
 * other declarations kept are text-align and the editor's font size / color.
 */
const TAGS = [
	"p",
	"h1",
	"h2",
	"h3",
	"h4",
	"h5",
	"h6",
	"br",
	"strong",
	"b",
	"em",
	"i",
	"u",
	"a",
	"ul",
	"ol",
	"li",
	"blockquote",
	"hr",
	"span",
	"img",
	"div",
	"article",
	"iframe",
	"figure",
	"figcaption",
];

const IMAGE_DATA = [
	"data-layout",
	"data-align",
	"data-width",
	"data-x",
	"data-y",
	"data-opacity",
	"data-rounded",
	"data-mobile",
	"data-decorative",
];

const ATTRIBUTES: Record<string, string[]> = {
	a: ["href", "target", "class", "aria-label"],
	span: ["class", "style", ...IMAGE_DATA],
	img: ["src", "alt", "width", "height", "loading", "decoding"],
	div: [
		"class",
		"data-provider",
		"data-id",
		"data-columns",
		"data-image",
		"data-variant",
		"data-ratio",
	],
	article: ["class", "data-decorative"],
	p: ["class", "style"],
	h2: ["style"],
	h3: ["class", "style"],
	iframe: [
		"src",
		"title",
		"loading",
		"allow",
		"allowfullscreen",
		"referrerpolicy",
	],
	figure: ["class", "data-align", "data-width"],
};

const CLASSES: Record<string, string[]> = {
	span: ["rc-img", "rc-img-cap"],
	div: ["rc-video", "rc-cards", "rc-card-media", "rc-card-body"],
	article: ["rc-card"],
	h3: ["rc-card-title"],
	p: ["rc-card-text"],
	a: ["rc-card-link"],
	figure: ["rt-figure"],
};

const PERCENT = /^-?\d{1,3}(?:\.\d{1,2})?%$/;
const LENGTH = /^\d{1,3}(?:\.\d{1,3})?(?:px|rem|em|pt|%)$/;
const COLOR = [
	/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i,
	/^rgba?\(\s*\d{1,3}%?\s*,\s*\d{1,3}%?\s*,\s*\d{1,3}%?\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)$/i,
];

const STYLES: Record<string, Record<string, RegExp[]>> = {
	p: { "text-align": [/^(?:left|right|center|justify)$/] },
	h2: { "text-align": [/^(?:left|right|center|justify)$/] },
	h3: { "text-align": [/^(?:left|right|center|justify)$/] },
	span: {
		// Rebuilt from data-* by transformTags below, never taken as sent.
		"--w": [PERCENT],
		"--x": [PERCENT],
		"--y": [PERCENT],
		"--o": [/^(?:0|1|0?\.\d{1,3})$/],
		// The existing editor's text styles (e.g. the 18px founder name).
		"font-size": [LENGTH],
		color: COLOR,
		"font-family": [/^[\w\s"',.-]{1,80}$/u],
	},
};

/** Matches the schema: these are the only frames the page may embed. */
const IFRAME_HOSTS = [
	"www.youtube-nocookie.com",
	"www.youtube.com",
	"youtube.com",
	"player.vimeo.com",
];

export function sanitizeRichPageHtml(html: string): string {
	return sanitizeHtmlLib(html, {
		allowedTags: TAGS,
		allowedAttributes: ATTRIBUTES,
		allowedClasses: CLASSES,
		allowedStyles: STYLES,
		allowedSchemes: ["http", "https", "mailto", "tel"],
		allowedSchemesByTag: { img: ["http", "https"], iframe: ["https"] },
		allowProtocolRelative: false,
		allowedIframeHostnames: IFRAME_HOSTS,
		// Dropped with their content, not unwrapped.
		nonTextTags: [
			"script",
			"style",
			"textarea",
			"option",
			"noscript",
			"template",
		],
		transformTags: {
			a: (tagName, attribs) => {
				const out = { ...attribs };
				if (!isSafeHref(out.href)) delete out.href;
				if (out.target !== "_blank") delete out.target;
				return { tagName, attribs: out };
			},
			span: (tagName, attribs) => {
				if (!/\brc-img\b/.test(attribs.class ?? "")) {
					return { tagName, attribs };
				}
				const a = normalizeImageAttrs({
					layout: attribs["data-layout"],
					align: attribs["data-align"],
					width: attribs["data-width"],
					x: attribs["data-x"],
					y: attribs["data-y"],
					opacity: attribs["data-opacity"] ?? 100,
				});
				return { tagName, attribs: { ...attribs, style: imageStyle(a) } };
			},
		},
	});
}
