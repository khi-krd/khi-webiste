import {
	ArrowsPointingOutIcon,
	ClockIcon,
	MapPinIcon,
	QueueListIcon,
} from "@heroicons/react/24/outline";
import { getTranslations } from "next-intl/server";
import {
	ScrollReveal,
	ScrollRevealItem,
} from "@/components/motion/scroll-reveal";
import { BackToIndexLink } from "@/components/ui/back-to-index";
import { CoverLightbox } from "@/components/ui/cover-lightbox";
import { Link } from "@/components/ui/link";
import { RichText } from "@/components/ui/rich-text";
import { FilmSeries } from "@/components/video/film-series";
import { VideoPlayerFrame } from "@/components/video/video-player-frame";
import type { VideoPosterCardProps } from "@/components/video/video-poster-card";
import { VideoRelatedGrid } from "@/components/video/video-related-grid";
import { homeInsetClass } from "@/lib/layout";
import { videoTagHref, videoTopicHref } from "@/lib/search/taxonomy-href";
import { cn } from "@/lib/utils";
import { formatDuration, formatFileSizeMb } from "@/lib/video/format";
import { buildVideoHref } from "@/lib/video-url";
import type { ResolvedVideoDetail } from "@/types/video";

type VideoDetailViewProps = {
	detail: ResolvedVideoDetail;
	relatedVideos?: VideoPosterCardProps[];
};

function MetaRow({
	label,
	value,
	ltr = false,
}: {
	label: string;
	value: React.ReactNode;
	ltr?: boolean;
}) {
	return (
		<div className="flex items-baseline justify-between gap-4 py-3.5">
			<dt className="shrink-0 text-label text-primary-foreground/55">
				{label}
			</dt>
			<dd
				className={cn(
					"text-end text-small font-medium leading-snug text-primary-foreground",
					ltr && "tabular-nums",
				)}
				dir={ltr ? "ltr" : undefined}
			>
				{value}
			</dd>
		</div>
	);
}

export async function VideoDetailView({
	detail,
	relatedVideos = [],
}: VideoDetailViewProps) {
	const t = await getTranslations("Video");
	// Back links are named after the menu entry for the section they return to.
	const tNav = await getTranslations("Nav");
	const isSeries = detail.clips.length > 1;

	// De-duplicated: the institute is often both director and producer, and
	// "X · X" reads as a mistake in a byline.
	const credits = Array.from(
		new Set([detail.director, detail.producer].filter(Boolean)),
	).join(" · ");
	const durationLabel = formatDuration(detail.durationSeconds);
	const fileSizeLabel = formatFileSizeMb(detail.fileSizeMb);
	const languageLabels = detail.contentLanguages.map((language) =>
		t(`detail.languages.${language}`),
	);

	// Sidebar facts: people are in the byline and duration/location are chips,
	// so this list keeps only the remaining record metadata.
	const metaRows: {
		label: string;
		value: React.ReactNode;
		ltr?: boolean;
	}[] = [
		detail.topicNames.length > 0
			? {
					label: t("detail.topic"),
					value: (
						<span className="inline-flex flex-wrap items-center justify-end gap-x-1">
							{detail.topicNames.map((name, index) => {
								const id = detail.topicIds[index];
								return (
									<span key={id ?? name}>
										{id != null ? (
											<Link
												href={videoTopicHref(id)}
												className="text-primary-foreground underline decoration-primary-foreground/25 underline-offset-2 transition-colors fine-hover:text-brand-on-dark fine-hover:decoration-brand-on-dark"
											>
												{name}
											</Link>
										) : (
											name
										)}
										{index < detail.topicNames.length - 1 ? "، " : ""}
									</span>
								);
							})}
						</span>
					),
				}
			: null,
		detail.categoryName
			? {
					label: t("detail.category"),
					value:
						detail.categoryId != null ? (
							<Link
								href={buildVideoHref({ category: detail.categoryId })}
								className="text-primary-foreground underline decoration-primary-foreground/25 underline-offset-2 transition-colors fine-hover:text-brand-on-dark fine-hover:decoration-brand-on-dark"
							>
								{detail.categoryName}
							</Link>
						) : (
							detail.categoryName
						),
				}
			: null,
		detail.resolution
			? { label: t("detail.resolution"), value: detail.resolution, ltr: true }
			: null,
		detail.fileFormat
			? {
					label: t("detail.fileFormat"),
					value: detail.fileFormat.toUpperCase(),
					ltr: true,
				}
			: null,
		fileSizeLabel
			? { label: t("detail.fileSize"), value: fileSizeLabel, ltr: true }
			: null,
		detail.publishmentDate
			? {
					label: t("detail.publishmentDate"),
					value: detail.publishmentDate,
					ltr: true,
				}
			: null,
		languageLabels.length > 0
			? {
					label: t("detail.languagesLabel"),
					value: languageLabels.join(" · "),
				}
			: null,
	].filter((row): row is NonNullable<typeof row> => row != null);

	return (
		<article className="min-h-svh bg-foreground text-primary-foreground">
			<header
				className={cn(
					"sticky top-0 z-20 bg-foreground/95 backdrop-blur-md",
					!isSeries && "border-b border-primary-foreground/20",
					homeInsetClass,
				)}
			>
				<div className="relative flex h-14 items-center justify-between gap-4 sm:h-16">
					<BackToIndexLink
						href="/videos"
						label={tNav("menuVideo")}
						ariaLabel={t("detail.back")}
						tone="dark"
					/>
					{!isSeries ? (
						<h1 className="min-w-0 truncate text-end font-heading text-small font-semibold sm:pointer-events-none sm:absolute sm:inset-x-0 sm:px-44 sm:text-center sm:text-body">
							{detail.title}
						</h1>
					) : null}
				</div>
			</header>

			{/* Header — title + description + byline beside the chips and the
			    record metadata, the same split as the film detail page. */}
			<div
				className={cn(
					homeInsetClass,
					"mx-auto max-w-7xl border-b border-primary-foreground/15 pt-8 pb-6 sm:pt-10 sm:pb-8 lg:pt-12 2xl:max-w-none",
				)}
			>
				<ScrollReveal className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,26rem)] lg:gap-10">
					<ScrollRevealItem className="min-w-0">
						<h1
							id="khi-series-title"
							className="scroll-mt-24 font-heading text-h1 font-bold leading-[1.1] text-balance text-primary-foreground"
						>
							{detail.title}
						</h1>
						{detail.description ? (
							<RichText
								content={detail.description}
								className="mt-4 max-w-prose text-justify text-body leading-relaxed text-primary-foreground/85"
							/>
						) : null}
						{credits ? (
							<p className="mt-3 text-label text-primary-foreground/60">
								{credits}
							</p>
						) : null}
					</ScrollRevealItem>

					<ScrollRevealItem className="min-w-0">
						<ul className="flex flex-wrap items-center gap-2 text-label text-primary-foreground/80">
							{isSeries ? (
								<li className="inline-flex items-center gap-1.5 border border-primary-foreground/20 bg-primary-foreground/4 px-3 py-1.5">
									<QueueListIcon className="size-4" aria-hidden />
									{t("shortfilms.series.episodeCount", {
										count: detail.clips.length,
									})}
								</li>
							) : null}
							{durationLabel ? (
								<li
									dir="ltr"
									className="inline-flex items-center gap-1.5 border border-primary-foreground/20 bg-primary-foreground/4 px-3 py-1.5 tabular-nums"
								>
									<ClockIcon className="size-4" aria-hidden />
									{durationLabel}
								</li>
							) : null}
							{detail.location ? (
								<li className="inline-flex items-center gap-1.5 border border-primary-foreground/20 bg-primary-foreground/4 px-3 py-1.5">
									<MapPinIcon className="size-4" aria-hidden />
									<Link
										href={buildVideoHref({ q: detail.location })}
										className="text-primary-foreground underline decoration-primary-foreground/25 underline-offset-2 transition-colors fine-hover:text-brand-on-dark fine-hover:decoration-brand-on-dark"
									>
										{detail.location}
									</Link>
								</li>
							) : null}
						</ul>
						{metaRows.length > 0 ? (
							<dl className="mt-4 divide-y divide-primary-foreground/12 border-t border-primary-foreground/15">
								{metaRows.map((row) => (
									<MetaRow
										key={row.label}
										label={row.label}
										value={row.value}
										ltr={row.ltr}
									/>
								))}
							</dl>
						) : null}
					</ScrollRevealItem>
				</ScrollReveal>
			</div>

			{/* Player body — playlist layout for multi-source clips, the cinema
			    frame for a single source. */}
			<div
				className={cn(
					homeInsetClass,
					"mx-auto max-w-7xl py-6 sm:py-8 2xl:max-w-none",
				)}
			>
				<ScrollReveal>
					<ScrollRevealItem>
						{isSeries ? (
							<FilmSeries
								clips={detail.clips}
								activeClipNumber={detail.activeClipNumber}
								seriesTitle={detail.title}
								playerKind={detail.playerKind}
								playableSrc={detail.playableSrc}
								poster={detail.coverUrl}
								noSourceLabel={t("detail.noSource")}
								labels={{
									episodes: t("detail.clips"),
									nowPlaying: t("detail.nowPlaying"),
									previousPart: t("shortfilms.series.previousPart"),
									nextPart: t("shortfilms.series.nextPart"),
									autoplay: t("shortfilms.series.autoplay"),
								}}
							/>
						) : (
							<VideoPlayerFrame
								playerKind={detail.playerKind}
								playableSrc={detail.playableSrc}
								title={detail.title}
								poster={detail.coverUrl}
								noSourceLabel={t("detail.noSource")}
								variant="cinema"
								surfaceOverlay={
									detail.coverUrl ? (
										<CoverLightbox
											src={detail.coverUrl}
											alt={detail.title}
											caption={detail.title}
											closeLabel={t("detail.lightboxClose")}
											triggerLabel={t("detail.lightboxOpen")}
											className="absolute end-3 top-3 z-10 max-w-fit"
										>
											<span className="inline-flex size-9 items-center justify-center border border-primary-foreground/25 bg-primary text-primary-foreground transition-opacity fine-hover:opacity-90">
												<ArrowsPointingOutIcon
													aria-hidden="true"
													className="size-4"
												/>
											</span>
										</CoverLightbox>
									) : null
								}
								clips={detail.clips}
								activeClipNumber={detail.activeClipNumber}
								clipLabels={{
									title: t("detail.clips"),
									play: t("detail.playClip"),
									nowPlaying: t("detail.nowPlaying"),
								}}
							/>
						)}
					</ScrollRevealItem>
				</ScrollReveal>
			</div>

			{/* One shared seam between program sections: space-y + hairline + pt. */}
			<div
				className={cn(
					homeInsetClass,
					"mx-auto max-w-7xl space-y-5 pb-10 sm:space-y-6 sm:pb-14 2xl:max-w-none",
				)}
			>
				{detail.tags.length > 0 ? (
					<ScrollReveal>
						<ScrollRevealItem>
							<div className="flex flex-wrap items-baseline gap-x-4 gap-y-2 border-t border-primary-foreground/20 pt-5 sm:pt-6">
								{detail.tags.map((tag) => (
									<Link
										key={tag}
										href={videoTagHref(tag)}
										className="text-body font-bold text-primary-foreground/80 no-underline transition-opacity fine-hover:opacity-75"
									>
										#{tag}
									</Link>
								))}
							</div>
						</ScrollRevealItem>
					</ScrollReveal>
				) : null}

				{relatedVideos.length > 0 ? (
					<ScrollReveal>
						<ScrollRevealItem>
							<VideoRelatedGrid
								title={t("detail.related")}
								cards={relatedVideos}
								dark
								seamClassName="pt-5 sm:pt-6"
							/>
						</ScrollRevealItem>
					</ScrollReveal>
				) : null}
			</div>
		</article>
	);
}
