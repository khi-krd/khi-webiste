import { generateHTML, generateJSON } from "@tiptap/html/server";
import { createRichPageExtensions } from "../../src/rich-page/schema";

const extensions = createRichPageExtensions();

/** Parse + serialize with the shared schema (what the editor would store). */
export function normalizeRichPage(html: string): string {
	return generateHTML(generateJSON(html, extensions), extensions);
}
