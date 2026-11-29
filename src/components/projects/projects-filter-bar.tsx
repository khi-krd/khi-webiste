"use client";

import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useTransition } from "react";
import { unifiedLabels } from "@/components/filters/filter-labels";
import type { FilterOption } from "@/components/filters/filters-shared";
import { UnifiedSearchBar } from "@/components/filters/UnifiedSearchBar";
import { useFilterSearch } from "@/components/filters/use-filter-search";
import { useRouter } from "@/i18n/navigation";
import type { ProjectsFilterOption } from "@/lib/project/page-data";
import { projectsHref } from "@/lib/projects-url";
import { useScrollToSection } from "@/lib/use-scroll-to-section";

type ProjectsFilterBarProps = {
	typeOptions: ProjectsFilterOption[];
	yearOptions: ProjectsFilterOption[];
	activeYear?: string | null;
	activeType?: string | null;
	activeQuery?: string | null;
	resultCount: number;
	className?: string;
};

/**
 * Style D — the writings-page bar: search + جۆر and ساڵ segments (both
 * single-select radio lists — the projects endpoint takes one of each).
 * State lives in the URL.
 */
export function ProjectsFilterBar({
	typeOptions,
	yearOptions,
	activeYear,
	activeType,
	activeQuery,
	resultCount,
	className,
}: ProjectsFilterBarProps) {
	const t = useTranslations("ProjectsPage");
	const locale = useLocale();
	const router = useRouter();
	const searchParams = useSearchParams();
	const [, startTransition] = useTransition();
	const { query, setQuery, schedule, cancel } = useFilterSearch(activeQuery);
	const scrollToSection = useScrollToSection();

	const navigate = useCallback(
		(
			opts: { type?: string | null; year?: string | null; q?: string },
			replace = false,
		) => {
			const href = projectsHref({
				year: "year" in opts ? opts.year : activeYear,
				type: "type" in opts ? opts.type : activeType,
				q: opts.q ?? query,
				page: 1,
			});
			startTransition(() => {
				if (replace) router.replace(href, { scroll: false });
				else router.push(href, { scroll: false });
				router.refresh();
				if (searchParams.toString()) scrollToSection("projects-content");
			});
		},
		[router, searchParams, scrollToSection, activeYear, activeType, query],
	);

	const types: FilterOption[] = typeOptions.map((option) => ({
		id: option.label,
		label: option.label,
		count: option.count,
	}));

	const years: FilterOption[] = yearOptions.map((option) => ({
		id: option.label,
		label: option.label,
		count: option.count,
	}));

	return (
		<UnifiedSearchBar
			className={className}
			labels={{
				...unifiedLabels(locale),
				searchLabel: t("search.label"),
				searchPlaceholder: t("search.label"),
				search: t("search.submit"),
			}}
			query={query}
			onQueryChange={(v) => {
				setQuery(v);
				schedule((value) => navigate({ q: value }, true), v);
			}}
			onSearchSubmit={(v) => {
				cancel();
				navigate({ q: v });
			}}
			extra={[
				{
					label: t("detail.type"),
					allLabel: t("filter.all"),
					noMatch: t("filters.noTypes"),
					options: types,
					selected: activeType ?? null,
					onChange: (id) => navigate({ type: id }),
				},
				{
					label: t("filters.years"),
					allLabel: t("filters.allYears"),
					noMatch: t("filters.noYears"),
					options: years,
					selected: activeYear ?? null,
					onChange: (id) => navigate({ year: id }),
				},
			]}
			resultCount={resultCount}
		/>
	);
}
