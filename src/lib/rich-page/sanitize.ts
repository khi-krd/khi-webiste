import sanitizeHtmlLib from "sanitize-html";
import {
	BUTTON_GROUP_ALIGNS,
	BUTTON_ICONS,
	BUTTON_SIZES,
	BUTTON_VARIANTS,
	columnsWrapperAttrs,
	imageStyle,
	isSafeHref,
	normalizeColumnsAttrs,
	normalizeImageAttrs,
	normalizeSectionAttrs,
	normalizeTableAttrs,
	sectionWrapperAttrs,
	spacerAttrs,
	TABLE_STYLES,
	tableWrapperAttrs,
} from "@/rich-page/schema";

/**
 * Allow-list for About rich-page HTML — exactly the tags, classes and data
 * attributes the shared schema (src/rich-page/schema.ts) emits, plus the
 * plain formatting tags pasted content may still carry (the schema turns
 * those into its own nodes or drops them, keeping the text).
 *
 * This runs BEFORE the schema re-parse in `renderRichPage`; the backend runs
 * the same rules on save (RichPageSanitizer.java). No free inline style
 * survives: `.rc-img`, `.rc-sec`, `.rc-cols` and `.rc-spacer` styles are
 * rebuilt from validated data-* values, and the only other declarations kept
 * are text-align and the editor's font size / color.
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
	"section",
	"table",
	"thead",
	"tbody",
	"tfoot",
	"tr",
	"th",
	"td",
	"colgroup",
	"col",
	"caption",
	"svg",
	"path",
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
	"data-fx",
	"data-fy",
	"data-rotate",
	"data-shadow",
	"data-border",
	"data-lightbox",
];

const SECTION_DATA = [
	"data-kind",
	"data-width",
	"data-pad-top",
	"data-pad-bot",
	"data-bg",
	"data-bg-color",
	"data-bg-color2",
	"data-bg-image",
	"data-bg-overlay",
	"data-bg-opacity",
	"data-min-h",
	"data-hide",
	"style",
	"id",
];

const TABLE_DATA = [
	"data-style",
	"data-align",
	"data-width",
	"data-wrap",
	"data-mobile",
	"data-sticky",
];

const CELL_ATTRS = [
	"colspan",
	"rowspan",
	"data-bg",
	"data-valign",
	"data-num",
	"data-label",
	"scope",
	"style",
];

const ATTRIBUTES: Record<string, string[]> = {
	a: [
		"href",
		"target",
		"rel",
		"title",
		"class",
		"aria-label",
		"data-variant",
		"data-size",
		"data-icon",
	],
	span: ["class", "style", ...IMAGE_DATA],
	img: ["src", "alt", "width", "height", "loading", "decoding"],
	section: ["class", ...SECTION_DATA],
	div: [
		"class",
		"data-provider",
		"data-id",
		"data-columns",
		"data-image",
		"data-variant",
		"data-ratio",
		"data-widths",
		"data-stack",
		"data-h",
		"aria-hidden",
		"data-align",
		"style",
	],
	svg: [
		"viewBox",
		"fill",
		"stroke",
		"stroke-width",
		"stroke-linecap",
		"stroke-linejoin",
		"aria-hidden",
	],
	path: ["d"],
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
	figure: ["class", ...TABLE_DATA],
	table: ["data-style"],
	thead: [],
	tbody: [],
	tfoot: [],
	tr: [],
	colgroup: [],
	col: ["span", "style"],
	caption: [],
	th: CELL_ATTRS,
	td: CELL_ATTRS,
};

const CLASSES: Record<string, string[]> = {
	span: ["rc-img", "rc-img-cap"],
	section: ["rc-sec"],
	div: [
		"rc-video",
		"rc-cards",
		"rc-card-media",
		"rc-card-body",
		"rc-sec-body",
		"rc-cols",
		"rc-col",
		"rc-spacer",
		"rc-btns",
	],
	article: ["rc-card"],
	h3: ["rc-card-title"],
	p: ["rc-card-text"],
	a: ["rc-card-link", "rc-btn"],
	figure: ["rt-figure", "rc-table"],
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
	section: {
		// Rebuilt from data-* by transformTags below, never taken as sent.
		"--pt": [LENGTH],
		"--pb": [LENGTH],
		"--bgc": COLOR,
		"--bg2": COLOR,
		"--bgoc": COLOR,
		"--bgimg": [/^url\("(?:https?:\/\/|\/)[^"']*"\)$/i],
		"--bgo": [/^(?:0|1|0?\.\d{1,3})$/],
		"--minh": [/^\d{1,3}vh$/],
	},
	div: {
		// Rebuilt from data-* by transformTags below, never taken as sent.
		"--cols": [/^\d{1,3}(?:\.\d)?fr(?: \d{1,3}(?:\.\d)?fr){1,3}$/],
		"--h": [/^\d{1,2}(?:\.\d{1,2})?rem$/],
	},
	span: {
		// Rebuilt from data-* by transformTags below, never taken as sent.
		"--w": [PERCENT],
		"--x": [PERCENT],
		"--y": [PERCENT],
		"--o": [/^(?:0|1|0?\.\d{1,3})$/],
		"--fx": [PERCENT],
		"--fy": [PERCENT],
		"--rot": [/^-?\d{1,2}(?:\.\d{1,2})?deg$/],
		// The existing editor's text styles (e.g. the 18px founder name).
		"font-size": [LENGTH],
		color: COLOR,
		"font-family": [/^[\w\s"',.-]{1,80}$/u],
	},
	td: {
		// Rebuilt from data-bg by transformTags below, never taken as sent.
		"--cbg": COLOR,
	},
	th: {
		"--cbg": COLOR,
	},
	col: {
		width: [/^-?\d{1,4}(?:\.\d{1,2})?(?:px|%)$/],
	},
};

/** Matches the schema: these are the only frames the page may embed. */
const IFRAME_HOSTS = [
	"www.youtube-nocookie.com",
	"www.youtube.com",
	"youtube.com",
	"player.vimeo.com",
];

/** td/th allow-list: spans, scope, data-* markers; style rebuilt from data-bg. */
function cellAttribs(attribs: Record<string, string>): Record<string, string> {
	const out: Record<string, string> = {};
	for (const key of ["colspan", "rowspan"] as const) {
		if (/^\d{1,2}$/.test(attribs[key] ?? "")) out[key] = attribs[key];
	}
	if (attribs.scope === "col" || attribs.scope === "row") {
		out.scope = attribs.scope;
	}
	const label = attribs["data-label"];
	if (typeof label === "string" && label.length > 0 && label.length <= 120) {
		out["data-label"] = label;
	}
	if (["top", "middle", "bottom"].includes(attribs["data-valign"] ?? "")) {
		out["data-valign"] = attribs["data-valign"];
	}
	if (attribs["data-num"] === "true") out["data-num"] = "true";
	const bg = attribs["data-bg"];
	if (bg && COLOR.some((re) => re.test(bg))) {
		out["data-bg"] = bg;
		out.style = `--cbg: ${bg};`;
	}
	return out;
}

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
				// rel is rebuilt, never trusted: noopener for new tabs, nofollow
				// only when the editor marked it.
				const rel: string[] = [];
				if (out.target === "_blank") rel.push("noopener", "noreferrer");
				if (/\bnofollow\b/.test(out.rel ?? "")) rel.push("nofollow");
				if (rel.length) out.rel = rel.join(" ");
				else delete out.rel;
				if (typeof out.title === "string") {
					out.title = out.title.trim().slice(0, 200) || "";
					if (!out.title) delete out.title;
				}
				// Button block: the class + data-* set must match the schema's
				// emit exactly (normalizeButtonAttrs would drop unknown values).
				if (/\brc-btn\b/.test(out.class ?? "")) {
					out.class = "rc-btn";
					if (
						!(BUTTON_VARIANTS as readonly string[]).includes(
							out["data-variant"] ?? "",
						)
					) {
						out["data-variant"] = "primary";
					}
					if (
						!(BUTTON_SIZES as readonly string[]).includes(
							out["data-size"] ?? "",
						)
					) {
						out["data-size"] = "md";
					}
					if (
						!(BUTTON_ICONS as readonly string[]).includes(
							out["data-icon"] ?? "",
						)
					) {
						delete out["data-icon"];
					}
					delete out["aria-label"];
				} else {
					delete out["data-variant"];
					delete out["data-size"];
					delete out["data-icon"];
				}
				return { tagName, attribs: out };
			},
			figure: (tagName, attribs) => {
				if (!/\brc-table\b/.test(attribs.class ?? "")) {
					return { tagName, attribs };
				}
				const a = normalizeTableAttrs({
					caption: undefined, // read from the figcaption children, not attrs
					tableStyle: attribs["data-style"],
					align: attribs["data-align"],
					wrap: attribs["data-wrap"],
					width: attribs["data-width"],
					mobile: attribs["data-mobile"],
					sticky: attribs["data-sticky"],
				});
				return { tagName, attribs: tableWrapperAttrs(a) };
			},
			table: (tagName, attribs) => {
				const style = attribs["data-style"];
				const out: Record<string, string> = {};
				if (
					typeof style === "string" &&
					(TABLE_STYLES as readonly string[]).includes(style)
				) {
					out["data-style"] = style;
				}
				return { tagName, attribs: out };
			},
			td: (tagName, attribs) => ({ tagName, attribs: cellAttribs(attribs) }),
			th: (tagName, attribs) => ({ tagName, attribs: cellAttribs(attribs) }),
			col: (tagName, attribs) => {
				// Keep only the column width the resizer stored.
				const width = /width\s*:\s*(\d{1,4}(?:\.\d{1,2})?(?:px|%))/i.exec(
					attribs.style ?? "",
				)?.[1];
				const out: Record<string, string> = {};
				if (/^\d{1,2}$/.test(attribs.span ?? "")) out.span = attribs.span;
				if (width) out.style = `width: ${width};`;
				return { tagName, attribs: out };
			},
			section: (tagName, attribs) => {
				if (!/\brc-sec\b/.test(attribs.class ?? "")) {
					return { tagName, attribs };
				}
				const a = normalizeSectionAttrs({
					kind: attribs["data-kind"],
					width: attribs["data-width"],
					padTop: attribs["data-pad-top"],
					padBot: attribs["data-pad-bot"],
					bg: attribs["data-bg"],
					bgColor: attribs["data-bg-color"],
					bgColor2: attribs["data-bg-color2"],
					bgImage: attribs["data-bg-image"],
					bgOverlay: attribs["data-bg-overlay"],
					bgOpacity: attribs["data-bg-opacity"],
					minH: attribs["data-min-h"],
					anchor: attribs.id,
					hide: attribs["data-hide"],
				});
				return { tagName, attribs: sectionWrapperAttrs(a) };
			},
			div: (tagName, attribs) => {
				const cls = attribs.class ?? "";
				if (/\brc-cols\b/.test(cls)) {
					const widths = String(attribs["data-widths"] ?? "").trim();
					const a = normalizeColumnsAttrs(
						{ widths, stack: attribs["data-stack"] },
						widths ? widths.split(/\s+/).length : 2,
					);
					return { tagName, attribs: columnsWrapperAttrs(a) };
				}
				if (/\brc-spacer\b/.test(cls)) {
					return { tagName, attribs: spacerAttrs(Number(attribs["data-h"])) };
				}
				if (/\brc-btns\b/.test(cls)) {
					const align = attribs["data-align"];
					return {
						tagName,
						attribs: {
							class: "rc-btns",
							"data-align": (BUTTON_GROUP_ALIGNS as readonly string[]).includes(
								align ?? "",
							)
								? String(align)
								: "start",
						},
					};
				}
				// Only columns, spacers and button rows carry a style/data-align
				// (rebuilt above).
				const {
					style: _style,
					"data-h": _h,
					"data-align": _a,
					...rest
				} = attribs;
				return { tagName, attribs: rest };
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
					fx: attribs["data-fx"],
					fy: attribs["data-fy"],
					rotate: attribs["data-rotate"],
					shadow: attribs["data-shadow"],
					border: attribs["data-border"],
					lightbox: attribs["data-lightbox"],
				});
				return { tagName, attribs: { ...attribs, style: imageStyle(a) } };
			},
		},
	});
}
