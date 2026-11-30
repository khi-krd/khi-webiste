import { getTranslations } from "next-intl/server";
import { HeaderNav } from "@/components/layout/header-nav";
import { HeaderShell } from "@/components/layout/header-shell";
import { Logo } from "@/components/layout/logo";
import {
	navBoxTriggerClass,
	navBoxTriggerLabelClass,
	navLinkClass,
} from "@/components/layout/nav-styles";
import { PublicationsDropdown } from "@/components/layout/publications-dropdown";
import { Container } from "@/components/ui/container";
import { DrawnBorder } from "@/components/ui/drawn-border";
import { ARCHIVE_HREF, LIBRARY_HREF, SERVICES_HREF } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { getNavMenuOverrides } from "@/lib/api/nav-menu";

/**
 * Site header. Server Component shell — interactive items live in <HeaderNav/>.
 *
 * Sticky top bar in document flow (not a floating overlay).
 *
 * Layout is PHYSICAL, not logical — the same geometry in ckb (RTL) and ku (LTR):
 *
 *   [logo · brand · خزمەتگوزاری · ئێمە] … [کتێبخانە · ئەرشیف · بڵاوکراوە · search|lang · ☰]
 *
 * `dir-row-unmirrored` un-mirrors the three structural rows (the bar and its two
 * clusters) so those blocks never swap sides between locales. Everything nested
 * inside them keeps normal flow, so ckb still READS right-to-left: ☰,
 * search/lang, بڵاوکراوە, ئەرشیف, کتێبخانە … خزمەتگوزاری, ئێمە, brand.
 *
 * Only ئەرشیف/کتێبخانە carry the drawn rectangle; بڵاوکراوە deliberately
 * shares the plain underline hover of خزمەتگوزاری/ئێمە.
 */
export async function Header() {
	const t = await getTranslations("Nav");
	// CMS overlay for the mega menu's background photos. Empty when the API is
	// unreachable — the overlay then renders the static config alone, so the
	// menu never depends on the CMS being up.
	const navMenu = await getNavMenuOverrides();

	return (
		<HeaderShell>
			<Container className="header-scale dir-row-unmirrored relative flex h-16 max-w-none items-center justify-between gap-3 px-4 sm:h-20 sm:gap-4 sm:px-6 lg:px-8 xl:px-10 2xl:max-w-[var(--canvas)]">
				<div className="dir-row-unmirrored flex min-w-0 items-center gap-4 xl:gap-6">
					<Logo compactAtLg />

					<nav
						aria-label={t("primary")}
						className="hidden items-center gap-0.5 lg:flex xl:gap-1"
					>
						<Link href={SERVICES_HREF} className={navLinkClass}>
							{t("services")}
						</Link>

						<Link href="/about" className={navLinkClass}>
							{t("us")}
						</Link>
					</nav>
				</div>

				{/* Wider seam here keeps the link group clearly apart from the
				    search/language tray. */}
				<div className="dir-row-unmirrored flex min-w-0 items-center gap-2 sm:gap-3 lg:gap-8 xl:gap-16 2xl:gap-32">
					<div className="hidden items-center gap-0.5 lg:flex xl:gap-1">
						<PublicationsDropdown />

						<a
							href={ARCHIVE_HREF}
							target="_blank"
							rel="noopener noreferrer"
							className={navBoxTriggerClass}
						>
							<DrawnBorder />
							<span className={navBoxTriggerLabelClass}>{t("archive")}</span>
						</a>

						<a
							href={LIBRARY_HREF}
							target="_blank"
							rel="noopener noreferrer"
							className={navBoxTriggerClass}
						>
							<DrawnBorder />
							<span className={navBoxTriggerLabelClass}>{t("library")}</span>
						</a>
					</div>

					<HeaderNav navMenu={navMenu} />
				</div>
			</Container>
		</HeaderShell>
	);
}
