"use client";

import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useMemo, useTransition } from "react";
import { unifiedLabels } from "@/components/filters/filter-labels";
import type { FilterOption } from "@/components/filters/filters-shared";
import type { UnifiedExtraList } from "@/components/filters/UnifiedSearchBar";
import { UnifiedSearchBar } from "@/components/filters/UnifiedSearchBar";
import { useFilterSearch } from "@/components/filters/use-filter-search";
import { useRouter } from "@/i18n/navigation";
import type { NewsCategoryOption } from "@/lib/mock/news";
import { buildNewsHref, type NewsUrlParams } from "@/lib/news-url";
import { useScrollToSection } from "@/lib/use-scroll-to-section";

type NewsFilterBarProps = {
	categories: NewsCategoryOption[];
	subCategories?: NewsCategoryOption[];
	tags?: string[];
	activeCategory?: string | null;
	activeSubCategory?: string | null;
	activeTag?: string | null;
	activeQuery?: string | null;
	resultCount: number;
	className?: string;
};

/**
 * Style D — the writings-page bar: search plus بەش / بابەت / تاگ segments
 * (single-select radio lists). Every dimension is carried forward so changing
 * one filter never silently drops the others from the URL.
 */
export function NewsFilterBar({
	categories,
	subCategories,
	tags,
	activeCategory,
	activeSubCategory,
	activeTag,
	activeQuery,
	resultCount,
	className,
}: NewsFilterBarProps) {
	const t = useTranslations("News");
	const locale = useLocale();
	const router = useRouter();
	const searchParams = useSearchParams();
	const [, startTransition] = useTransition();
	const { query, setQuery, schedule, cancel } = useFilterSearch(activeQuery);
	const scrollToSection = useScrollToSection();

	const activeFilters = useMemo<NewsUrlParams>(
		() => ({
			category: activeCategory ?? null,
			subcategory: activeSubCategory ?? null,
			tag: activeTag ?? null,
			q: activeQuery ?? null,
		}),
		[activeCategory, activeSubCategory, activeTag, activeQuery],
	);

	const navigate = useCallback(
		(next: NewsUrlParams, replace = false) => {
			const href = buildNewsHref({ ...activeFilters, ...next, page: 1 });
			startTransition(() => {
				if (replace) router.replace(href, { scroll: false });
				else router.push(href, { scroll: false });
				router.refresh();
				if (searchParams.toString()) scrollToSection("news-grid");
			});
		},
		[activeFilters, router, searchParams, scrollToSection],
	);

	const categoryOptions: FilterOption[] = categories.map((option) => ({
		id: option.key,
		label: option.label,
	}));
	const subCategoryOptions: FilterOption[] = (subCategories ?? []).map(
		(option) => ({ id: option.key, label: option.label }),
	);
	// A deep-linked tag may sit outside the collected list — pin it so it can
	// still be seen and cleared.
	const tagOptions: FilterOption[] = useMemo(() => {
		const options = (tags ?? []).map((tag) => ({ id: tag, label: tag }));
		if (activeTag && !(tags ?? []).includes(activeTag)) {
			options.unshift({ id: activeTag, label: activeTag });
		}
		return options;
	}, [tags, activeTag]);

	const extras: UnifiedExtraList[] = [];
	if (categoryOptions.length) {
		extras.push({
			label: t("filter.category"),
			allLabel: t("filter.all"),
			noMatch: t("filter.noCategories"),
			options: categoryOptions,
			selected: activeCategory ?? null,
			onChange: (id) => navigate({ category: id }),
		});
	}
	if (subCategoryOptions.length) {
		extras.push({
			label: t("filter.subcategories"),
			allLabel: t("filter.all"),
			noMatch: t("filter.noSubcategories"),
			options: subCategoryOptions,
			selected: activeSubCategory ?? null,
			onChange: (id) => navigate({ subcategory: id }),
		});
	}
	if (tagOptions.length) {
		extras.push({
			label: t("filter.tags"),
			allLabel: t("filter.all"),
			noMatch: t("filter.noTags"),
			options: tagOptions,
			selected: activeTag ?? null,
			onChange: (id) => navigate({ tag: id }),
		});
	}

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
			extra={extras.length ? extras : undefined}
			resultCount={resultCount}
		/>
	);
}
