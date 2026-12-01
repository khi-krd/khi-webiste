import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { renderRichPage } from "../../src/lib/rich-page/render";
import { compareWords, htmlToWords } from "../../src/rich-page/text";
import { buildLanguage, type LegacyInput } from "./build.mjs";
import { normalizeRichPage } from "./normalize.mjs";

const fixtures = join(import.meta.dirname, "__fixtures__");
// The real About data as backed up before the migration (public content).
const input = JSON.parse(
	readFileSync(join(fixtures, "legacy-about.json"), "utf8"),
) as LegacyInput;

/** What visitors saw on the old page, minus the hero and the card buttons. */
function liveWords(lang: "ckb" | "ku"): string[] {
	const skip = {
		ckb: ["دەربارەی ئێمە", "ئێمە کێین (کێین ئەم)", "زیاتر"],
		ku: ["Derbarê Me", "EM KÊ NE (KÎ NE EV)", "Zêdetir"],
	}[lang];
	return readFileSync(join(fixtures, `live-text-${lang}.txt`), "utf8")
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line && !skip.includes(line))
		.join(" ")
		.split(/\s+/);
}

describe.each(["ckb", "ku"] as const)("About migration (%s)", (lang) => {
	const built = buildLanguage(input, lang);

	it("keeps every word of the old content, in order", () => {
		const diff = compareWords(built.expectedWords, built.actualWords);
		expect(diff.firstDifference).toBeNull();
		expect(diff.ok).toBe(true);
	});

	it("matches the text visitors saw on the live page", () => {
		expect(compareWords(liveWords(lang), htmlToWords(built.html)).ok).toBe(
			true,
		);
	});

	it("keeps every image and link", () => {
		expect(built.actualImages).toEqual(built.expectedImages);
		expect(built.actualImages).toHaveLength(9);
		expect(built.actualLinks).toEqual([
			"/contact",
			"/services#6",
			"/donate",
			"/services#4",
			"/services#7",
		]);
	});

	it("is stable under the schema (what the editor will store)", () => {
		expect(normalizeRichPage(built.html)).toBe(built.html);
	});

	it("renders on the website exactly as built", () => {
		expect(withLazyFirst(renderRichPage(built.html))).toBe(built.html);
	});

	it("is deterministic (safe to run twice)", () => {
		expect(buildLanguage(input, lang).html).toBe(built.html);
	});
});

describe("About migration layout", () => {
	it("puts the founder portrait on each language's reading-start side", () => {
		expect(buildLanguage(input, "ckb").html).toMatch(
			/<h2><span class="rc-img" data-layout="wrap-right"/,
		);
		expect(buildLanguage(input, "ku").html).toMatch(
			/<h2><span class="rc-img" data-layout="wrap-left"/,
		);
	});

	it("keeps the logo small beside the text on phones", () => {
		expect(buildLanguage(input, "ckb").html).toContain(
			'data-layout="wrap-left" data-width="16" data-mobile="keep"',
		);
	});

	it("sets width and height on every image", () => {
		for (const img of buildLanguage(input, "ku").html.match(/<img\b[^>]*>/g) ??
			[]) {
			expect(img).toMatch(/ width="\d+" height="\d+"/);
		}
	});
});

function withLazyFirst(html: string): string {
	return html.replace(
		' loading="eager" fetchpriority="high"',
		' loading="lazy"',
	);
}
