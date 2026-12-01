/**
 * About page → rich page: pure builder used by the migration CLI and tests.
 *
 * Rebuilds, per language, everything the current About page shows below the
 * hero — mission text (+ logo), founder, team, partners — as ONE rich-page
 * document in the shared schema. Text is copied verbatim; images keep their
 * URLs; partner links stay links. The old records are never modified.
 *
 * The section order, fallbacks and labels mirror
 * src/app/[locale]/about/page.tsx and src/lib/about/resolve.ts as deployed.
 */
import type { JSONContent } from "@tiptap/core";
import { generateHTML, generateJSON } from "@tiptap/html/server";
import { marked } from "marked";
import {
	type CardGroupAttrs,
	createRichPageExtensions,
	DEFAULT_CARD,
	normalizeImageAttrs,
} from "../../src/rich-page/schema";
import { htmlToWords } from "../../src/rich-page/text";

export type Lang = "ckb" | "ku";

/** Rows as exported by `row_to_json` (snake_case DB columns). */
export type LegacyAbout = {
	id: number;
	body_ckb: string | null;
	body_kmr: string | null;
	founder_name_ckb: string | null;
	founder_name_kmr: string | null;
	founder_bio_ckb: string | null;
	founder_bio_kmr: string | null;
	founder_image_url: string | null;
};
export type LegacyTeamMember = {
	id: number;
	active: boolean;
	name_ckb: string | null;
	name_kmr: string | null;
	role_ckb: string | null;
	role_kmr: string | null;
	bio_ckb: string | null;
	bio_kmr: string | null;
	office: string | null;
	member_type: string | null;
	image_url: string | null;
	display_order: number | null;
};
export type LegacyPartner = {
	id: number;
	active: boolean;
	name_ckb: string | null;
	name_kmr: string | null;
	description_ckb: string | null;
	description_kmr: string | null;
	logo_url: string | null;
	website_url: string | null;
	display_order: number | null;
};
export type LegacyInput = {
	about: LegacyAbout;
	team: LegacyTeamMember[];
	partners: LegacyPartner[];
	/** about_logo_url || logo_url from site_settings. */
	logoUrl: string | null;
	/** Effective "About.*" UI strings per locale (DB text-blocks over bundled JSON). */
	texts: Record<Lang, Record<string, string>>;
	/** Intrinsic pixel size of every image URL, for width/height attributes. */
	imageSizes: Record<string, { width: number; height: number }>;
};

const extensions = createRichPageExtensions();

function firstNonBlank(
	...values: (string | null | undefined)[]
): string | null {
	for (const value of values)
		if (value && value.trim().length > 0) return value;
	return null;
}

/** Locale-preferred value with the other language as fallback (resolve.ts). */
function pick(
	lang: Lang,
	ckb: string | null | undefined,
	kmr: string | null | undefined,
) {
	return lang === "ckb" ? firstNonBlank(ckb, kmr) : firstNonBlank(kmr, ckb);
}

/** Same detection as src/lib/rich-text/content-type.ts. */
function isHtml(value: string): boolean {
	const trimmed = value.trim();
	if (!trimmed.startsWith("<")) return false;
	if (
		/<(p|h[1-6]|ul|ol|li|table|blockquote|figure|pre|hr)[\s>/]/i.test(trimmed)
	)
		return true;
	if (/^<(video|audio|img)\b/i.test(trimmed)) return false;
	return true;
}

/** Stored body (HTML or legacy Markdown) → the HTML the old page rendered. */
export function legacyBodyHtml(body: string): string {
	const trimmed = body.trim();
	if (!trimmed) return "";
	if (isHtml(trimmed)) return trimmed;
	// Same options as the site's renderRichText: GFM + single newline = <br>.
	return marked.parse(trimmed, {
		async: false,
		gfm: true,
		breaks: true,
	}) as string;
}

const OFFICE_ALIASES: Record<string, "sulaymaniyah" | "duhok"> = {
	ERBIL: "sulaymaniyah",
	SULAYMANIYAH: "sulaymaniyah",
	SULAYMANIYA: "sulaymaniyah",
	DUHOK: "duhok",
};
function officeOf(office: string | null): "sulaymaniyah" | "duhok" {
	if (!office) return "sulaymaniyah";
	return (
		OFFICE_ALIASES[office.trim().toUpperCase().replace(/[\s-]/g, "_")] ??
		"sulaymaniyah"
	);
}
const isManager = (m: LegacyTeamMember) =>
	m.member_type?.trim().toUpperCase() === "MANAGER";
const byOrder = <T extends { display_order: number | null }>(a: T, b: T) =>
	(a.display_order ?? 0) - (b.display_order ?? 0);

function textNodes(text: string): JSONContent[] {
	// A newline was shown as a line break (whitespace-pre-line) — keep it one.
	const parts = text.split("\n");
	const out: JSONContent[] = [];
	parts.forEach((part, i) => {
		if (i > 0) out.push({ type: "hardBreak" });
		if (part) out.push({ type: "text", text: part });
	});
	return out;
}

function paragraph(text: string): JSONContent {
	return { type: "paragraph", content: textNodes(text) };
}

function heading(level: 2 | 3, content: JSONContent[]): JSONContent {
	return { type: "heading", attrs: { level }, content };
}

function image(
	input: LegacyInput,
	src: string,
	alt: string,
	attrs: Record<string, unknown>,
): JSONContent {
	const size = input.imageSizes[src];
	return {
		type: "pageImage",
		attrs: normalizeImageAttrs({
			src,
			alt,
			naturalWidth: size?.width,
			naturalHeight: size?.height,
			...attrs,
		}),
	};
}

function card(
	input: LegacyInput,
	{
		src,
		alt,
		title,
		text,
		href,
	}: {
		src: string | null;
		alt: string;
		title: string;
		text: string;
		href: string | null;
	},
): JSONContent {
	const size = src ? input.imageSizes[src] : undefined;
	return {
		type: "card",
		attrs: {
			...DEFAULT_CARD,
			src,
			alt,
			naturalWidth: size?.width ?? null,
			naturalHeight: size?.height ?? null,
			href,
		},
		content: [
			{
				type: "cardTitle",
				content: title ? [{ type: "text", text: title }] : [],
			},
			{ type: "cardText", content: text ? [{ type: "text", text }] : [] },
		],
	};
}

function cardGroup(attrs: CardGroupAttrs, cards: JSONContent[]): JSONContent {
	return { type: "cardGroup", attrs, content: cards };
}

export type BuiltLanguage = {
	lang: Lang;
	html: string;
	/** Words the old page showed below the hero, in order. */
	expectedWords: string[];
	actualWords: string[];
	expectedImages: string[];
	actualImages: string[];
	expectedLinks: string[];
	actualLinks: string[];
};

/** Build one language's document + everything the verification needs. */
export function buildLanguage(input: LegacyInput, lang: Lang): BuiltLanguage {
	const t = (key: string) => input.texts[lang][key] ?? "";
	const { about } = input;
	const doc: JSONContent[] = [];
	const expectedText: string[] = [];
	const expectedImages: string[] = [];
	const expectedLinks: string[] = [];

	// ── Mission: logo + body (or the bundled mission paragraphs when empty) ──
	const rawBody = (lang === "ckb" ? about.body_ckb : about.body_kmr)?.trim()
		? lang === "ckb"
			? about.body_ckb
			: about.body_kmr
		: // resolveAboutContent falls back to the other language's block only
			// when this language's block is missing entirely; an empty body
			// renders the i18n paragraphs instead.
			null;
	const bodyHtml = rawBody
		? legacyBodyHtml(rawBody)
		: ["About.mission.p1", "About.mission.p2", "About.mission.p3"]
				.map((k) => t(k))
				.filter(Boolean)
				.map((p) => `<p>${escapeHtml(p)}</p>`)
				.join("");
	expectedText.push(bodyHtml);
	const bodyDoc: JSONContent[] =
		(generateJSON(bodyHtml, extensions).content as JSONContent[] | undefined) ??
		[];
	if (input.logoUrl) {
		expectedImages.push(input.logoUrl);
		const logo = image(input, input.logoUrl, t("About.heroTitle"), {
			layout: "wrap-left",
			width: 16,
			mobile: "keep",
		});
		const first = bodyDoc.find((n) => n.type === "paragraph");
		if (first) first.content = [logo, ...(first.content ?? [])];
		else bodyDoc.unshift({ type: "paragraph", content: [logo] });
	}
	doc.push(...bodyDoc);

	// ── Founder ─────────────────────────────────────────────────────────────
	const founderName = pick(
		lang,
		about.founder_name_ckb,
		about.founder_name_kmr,
	);
	const founderBio = pick(lang, about.founder_bio_ckb, about.founder_bio_kmr);
	const founderImage = about.founder_image_url?.trim() || null;
	if (founderName || founderBio || founderImage) {
		doc.push({ type: "horizontalRule" });
		const headingContent: JSONContent[] = [];
		if (founderImage) {
			expectedImages.push(founderImage);
			// The portrait sits on the reading-start side, as on the old page.
			headingContent.push(
				image(input, founderImage, founderName ?? t("About.founder.imageAlt"), {
					layout: lang === "ckb" ? "wrap-right" : "wrap-left",
					width: 36,
				}),
			);
		}
		const name = founderName ?? t("About.founder.name");
		if (name) headingContent.push({ type: "text", text: name });
		doc.push(heading(2, headingContent));
		expectedText.push(escapeHtml(name));
		const role1 = t("About.founder.role1");
		if (role1.trim()) {
			doc.push(paragraph(role1));
			expectedText.push(escapeHtml(role1));
		}
		const bio = founderBio ?? t("About.founder.role2");
		if (bio) {
			doc.push(paragraph(bio));
			expectedText.push(escapeHtml(bio));
		}
	}

	// ── Team: managers, then each office ────────────────────────────────────
	const members = input.team.filter((m) => m.active !== false);
	const cityLabel = (office: string | null) =>
		t(`About.team.cities.${officeOf(office)}`);
	const memberCards = (list: LegacyTeamMember[], withCity: boolean) =>
		[...list].sort(byOrder).map((m) => {
			const name = pick(lang, m.name_ckb, m.name_kmr) ?? "";
			const parts = [
				pick(lang, m.role_ckb, m.role_kmr),
				withCity ? cityLabel(m.office) : null,
				pick(lang, m.bio_ckb, m.bio_kmr),
			].filter((p): p is string => !!p && !!p.trim());
			const src = m.image_url?.trim() || null;
			if (src) expectedImages.push(src);
			expectedText.push(escapeHtml(name), ...parts.map(escapeHtml));
			return card(input, {
				src,
				alt: name,
				title: name,
				text: parts.join(" "),
				href: null,
			});
		});
	const teamGroup: CardGroupAttrs = {
		columns: 4,
		image: "top",
		variant: "plain",
		ratio: "1:1",
	};
	const teamSections: [string, LegacyTeamMember[], boolean][] = [
		[t("About.team.managers"), members.filter(isManager), true],
		[
			t("About.team.offices.sulaymaniyah"),
			members.filter(
				(m) => !isManager(m) && officeOf(m.office) === "sulaymaniyah",
			),
			false,
		],
		[
			t("About.team.offices.duhok"),
			members.filter((m) => !isManager(m) && officeOf(m.office) === "duhok"),
			false,
		],
	];
	const filled = teamSections.filter(([, list]) => list.length > 0);
	if (filled.length) doc.push({ type: "horizontalRule" });
	for (const [label, list, withCity] of filled) {
		doc.push(heading(2, label ? [{ type: "text", text: label }] : []));
		expectedText.push(escapeHtml(label));
		doc.push(cardGroup(teamGroup, memberCards(list, withCity)));
	}

	// ── Partners ────────────────────────────────────────────────────────────
	const partners = input.partners
		.filter((p) => p.active !== false)
		.sort(byOrder);
	if (partners.length) {
		doc.push({ type: "horizontalRule" });
		const title = t("About.partners.title");
		doc.push(heading(2, title ? [{ type: "text", text: title }] : []));
		expectedText.push(escapeHtml(title));
		const cards = partners.map((p) => {
			const name = pick(lang, p.name_ckb, p.name_kmr) ?? "";
			const description =
				pick(lang, p.description_ckb, p.description_kmr) ?? "";
			const src = p.logo_url?.trim() || null;
			const href = p.website_url?.trim() || null;
			if (src) expectedImages.push(src);
			if (href) expectedLinks.push(href);
			expectedText.push(escapeHtml(name), escapeHtml(description));
			return card(input, {
				src,
				alt: name,
				title: name,
				text: description,
				href,
			});
		});
		doc.push(
			cardGroup(
				{ columns: 3, image: "top", variant: "border", ratio: "4:3" },
				cards,
			),
		);
	}

	// The whole legacy page becomes ONE text section (spec §1). generateJSON
	// may already have wrapped the body run in a pageSection — flatten so
	// nothing nests.
	const flat: JSONContent[] = [];
	for (const n of doc) {
		if (n.type === "pageSection") flat.push(...(n.content ?? []));
		else flat.push(n);
	}
	const html = generateHTML(
		{
			type: "doc",
			content: [{ type: "pageSection", attrs: {}, content: flat }],
		},
		extensions,
	);
	return {
		lang,
		html,
		expectedWords: htmlToWords(expectedText.join(" ")),
		actualWords: htmlToWords(html),
		expectedImages,
		actualImages: [...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map((m) =>
			decode(m[1]),
		),
		expectedLinks,
		actualLinks: [
			...html.matchAll(/<a class="rc-card-link" href="([^"]+)"/g),
		].map((m) => decode(m[1])),
	};
}

function escapeHtml(text: string): string {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;");
}
function decode(text: string): string {
	return text.replace(/&amp;/g, "&");
}
