import type {
	FounderPerson,
	OfficeTeam,
	PartnerItem,
	TeamMember,
} from "@/lib/mock/about";
import { isRichPageEmpty } from "@/rich-page/text";
import type { About, AboutContent } from "@/types/about";
import type { Partner } from "@/types/partner";
import type { TeamMember as ApiTeamMember } from "@/types/team";

function firstNonBlank(
	...values: (string | null | undefined)[]
): string | null {
	for (const value of values) {
		if (value && value.trim().length > 0) {
			return value;
		}
	}
	return null;
}

export function resolveAboutContent(
	locale: string,
	page: About,
): AboutContent | null {
	if (locale === "ckb") {
		return page.ckbContent ?? page.kmrContent ?? null;
	}
	return page.kmrContent ?? page.ckbContent ?? null;
}

export type ResolvedRichPage = {
	html: string;
	/** Language of the document actually shown (the other one when this is empty). */
	lang: "ckb" | "ku";
	dir: "rtl" | "ltr";
};

/**
 * The published rich document for `locale`. When this language has no
 * document yet the other language's is shown, marked with its own lang/dir.
 * `null` → the page renders its old sections (also the rollback path).
 */
export function resolveRichPage(
	locale: string,
	page: About | null,
): ResolvedRichPage | null {
	if (!page?.richPublished) {
		return null;
	}
	const ckb = page.ckbContent?.richBody?.trim() || "";
	const ku = page.kmrContent?.richBody?.trim() || "";
	const order: ["ckb" | "ku", string][] =
		locale === "ckb"
			? [
					["ckb", ckb],
					["ku", ku],
				]
			: [
					["ku", ku],
					["ckb", ckb],
				];
	const hit = order.find(([, html]) => !isRichPageEmpty(html));
	if (!hit) {
		return null;
	}
	const [lang, html] = hit;
	return { html, lang, dir: lang === "ckb" ? "rtl" : "ltr" };
}

export function resolveAboutSlug(locale: string, page: About): string | null {
	if (locale === "ckb") {
		return firstNonBlank(page.slugCkb, page.slugKmr);
	}
	return firstNonBlank(page.slugKmr, page.slugCkb);
}

export function resolveAboutStatLabel(
	locale: string,
	stat: { labelCkb?: string | null; labelKmr?: string | null },
): string | null {
	if (locale === "ckb") {
		return firstNonBlank(stat.labelCkb, stat.labelKmr);
	}
	return firstNonBlank(stat.labelKmr, stat.labelCkb);
}

export type ResolvedFounder = FounderPerson & {
	name: string | null;
	bio: string | null;
};

export function resolveFounderFromAbout(
	locale: string,
	page: About | null,
): ResolvedFounder | null {
	if (!page) {
		return null;
	}

	const name =
		locale === "ckb"
			? firstNonBlank(page.founderNameCkb, page.founderNameKmr)
			: firstNonBlank(page.founderNameKmr, page.founderNameCkb);
	const bio =
		locale === "ckb"
			? firstNonBlank(page.founderBioCkb, page.founderBioKmr)
			: firstNonBlank(page.founderBioKmr, page.founderBioCkb);

	// The portrait is optional: a page that carries the founder's name and story
	// but no picture is still real content, and dropping it lost both.
	if (!name && !bio && !page.founderImageUrl) {
		return null;
	}

	return {
		image: {
			url: page.founderImageUrl ?? "",
			alt: name ?? undefined,
		},
		name,
		bio,
	};
}

const TEAM_OFFICE_ALIASES: Record<string, OfficeTeam["id"]> = {
	ERBIL: "sulaymaniyah",
	SULAYMANIYAH: "sulaymaniyah",
	SULAYMANIYA: "sulaymaniyah",
	DUHOK: "duhok",
};

function resolveTeamOfficeId(
	office: string | null | undefined,
): OfficeTeam["id"] {
	if (!office) {
		return "sulaymaniyah";
	}

	const normalized = office.trim().toUpperCase().replace(/[\s-]/g, "_");
	return TEAM_OFFICE_ALIASES[normalized] ?? "sulaymaniyah";
}

function resolveTeamMember(locale: string, member: ApiTeamMember): TeamMember {
	const name =
		locale === "ckb"
			? firstNonBlank(member.nameCkb, member.nameKmr)
			: firstNonBlank(member.nameKmr, member.nameCkb);
	const role =
		locale === "ckb"
			? firstNonBlank(member.roleCkb, member.roleKmr)
			: firstNonBlank(member.roleKmr, member.roleCkb);
	const bio =
		locale === "ckb"
			? firstNonBlank(member.bioCkb, member.bioKmr)
			: firstNonBlank(member.bioKmr, member.bioCkb);

	return {
		id: String(member.id),
		image: {
			url: member.imageUrl ?? "/menu/1.jpg",
			alt: name ?? undefined,
		},
		name: name ?? undefined,
		role: role ?? undefined,
		bio: bio ?? undefined,
	};
}

function isManager(member: ApiTeamMember): boolean {
	return member.memberType?.trim().toUpperCase() === "MANAGER";
}

export type ResolvedManager = TeamMember & {
	officeId: OfficeTeam["id"];
};

/** Managers sit in their own section after the founder — each still belongs
 * to one of the two cities, shown as a label on the card. */
export function resolveManagers(
	locale: string,
	members: ApiTeamMember[],
): ResolvedManager[] {
	return members
		.filter(isManager)
		.slice()
		.sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
		.map((member) => ({
			...resolveTeamMember(locale, member),
			officeId: resolveTeamOfficeId(member.office),
		}));
}

export function resolveTeamOffices(
	locale: string,
	members: ApiTeamMember[],
): OfficeTeam[] {
	const grouped = new Map<OfficeTeam["id"], TeamMember[]>();

	for (const member of members) {
		if (isManager(member)) continue;
		const officeId = resolveTeamOfficeId(member.office);
		const resolvedMember = resolveTeamMember(locale, member);
		const existing = grouped.get(officeId) ?? [];
		existing.push(resolvedMember);
		grouped.set(officeId, existing);
	}

	const offices: OfficeTeam[] = [
		{ id: "sulaymaniyah", members: [] },
		{ id: "duhok", members: [] },
	];

	for (const office of offices) {
		office.members =
			grouped
				.get(office.id)
				?.sort(
					(a, b) =>
						(members.find((entry) => String(entry.id) === a.id)?.displayOrder ??
							0) -
						(members.find((entry) => String(entry.id) === b.id)?.displayOrder ??
							0),
				) ?? [];
	}

	return offices.filter((office) => office.members.length > 0);
}

export function resolvePartnerItems(
	locale: string,
	partners: Partner[],
): PartnerItem[] {
	return partners
		.sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
		.map((partner) => {
			const title =
				locale === "ckb"
					? firstNonBlank(partner.nameCkb, partner.nameKmr)
					: firstNonBlank(partner.nameKmr, partner.nameCkb);
			const description =
				locale === "ckb"
					? firstNonBlank(partner.descriptionCkb, partner.descriptionKmr)
					: firstNonBlank(partner.descriptionKmr, partner.descriptionCkb);
			const slug = String(partner.id);

			return {
				id: slug,
				slug,
				image: {
					url: partner.logoUrl ?? "/menu/1.jpg",
					alt: title ?? undefined,
				},
				href: partner.websiteUrl ?? "#",
				title: title ?? undefined,
				description: description ?? undefined,
			};
		});
}
