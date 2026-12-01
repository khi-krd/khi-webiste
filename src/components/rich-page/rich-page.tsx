import { RichLightbox } from "@/components/rich-page/rich-lightbox";
import { renderRichPage } from "@/lib/rich-page/render";

type RichPageProps = {
	/** Stored rich-page HTML (sanitized again + rebuilt from the schema here). */
	html: string;
	lang: "ckb" | "ku";
	dir: "rtl" | "ltr";
	"aria-labelledby"?: string;
};

/**
 * A document designed in the dashboard's About page designer. Same wrapper
 * (`.rc-viewport > .rc-shell > .rc-doc`) and the same stylesheet
 * (src/rich-page/rich-page.css) as the designer's canvas, so the page looks
 * exactly as the editor showed it. Server component.
 */
export function RichPage({ html, lang, dir, ...props }: RichPageProps) {
	const rendered = renderRichPage(html);
	if (!rendered) {
		return null;
	}
	return (
		<section className="rc-viewport" {...props}>
			<RichLightbox />
			<div className="rc-shell">
				<article
					className="rc-doc"
					lang={lang}
					dir={dir}
					// biome-ignore lint/security/noDangerouslySetInnerHtml: renderRichPage() allow-list sanitizes (lib/rich-page/sanitize.ts) and then rebuilds the HTML from the editor's own schema, so only rc-* structures and basic text markup can reach the page.
					dangerouslySetInnerHTML={{ __html: rendered }}
				/>
			</div>
		</section>
	);
}
