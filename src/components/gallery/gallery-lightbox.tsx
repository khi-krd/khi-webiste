"use client";

import {
	ChevronLeftIcon,
	ChevronRightIcon,
	MagnifyingGlassMinusIcon,
	MagnifyingGlassPlusIcon,
	XMarkIcon,
} from "@heroicons/react/24/outline";
import NextImage from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	formatAspectRatio,
	formatFileSizeBytes,
	type GalleryAlbumMetadataLabels,
	type GalleryLightboxItem,
} from "@/components/gallery/gallery-album-item";
import { prefersReducedMotion } from "@/components/motion/scroll-reveal";
import { DirectionalIcon } from "@/components/ui/directional-icon";
import { ImageWatermark } from "@/components/ui/image-watermark";
import { MediaMark } from "@/components/ui/media-mark";
import { Prose } from "@/components/ui/prose";
import { useGestureZoom } from "@/lib/use-gesture-zoom";
import { useScrollLock } from "@/lib/use-scroll-lock";
import { cn } from "@/lib/utils";

export type { GalleryLightboxItem };

type GalleryLightboxProps = {
	items: GalleryLightboxItem[];
	activeIndex: number | null;
	onActiveIndexChange: (index: number | null) => void;
	dialogRef: React.RefObject<HTMLDialogElement | null>;
	closeLabel: string;
	previousLabel: string;
	nextLabel: string;
	zoomInLabel: string;
	zoomOutLabel: string;
	metadataLabels: GalleryAlbumMetadataLabels;
	fallbackTitle?: string;
};

const navButtonClass =
	"inline-flex size-9 items-center justify-center border border-primary-foreground/25 bg-transparent text-primary-foreground transition-colors active:scale-95";

function hasDimensions(item: GalleryLightboxItem): boolean {
	return item.widthPx != null && item.heightPx != null;
}

function hasMetadataRows(item: GalleryLightboxItem): boolean {
	return (
		hasDimensions(item) ||
		item.humanReadableSize != null ||
		item.fileSizeBytes != null ||
		item.mimeType != null ||
		item.aspectRatio != null ||
		item.sortOrder != null ||
		item.externalUrl != null ||
		item.embedUrl != null
	);
}

function MetadataRow({
	label,
	children,
}: {
	label: string;
	children: React.ReactNode;
}) {
	return (
		<div className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
			<dt className="label font-medium text-background">{label}</dt>
			<dd className="text-small text-background/65 sm:text-end">{children}</dd>
		</div>
	);
}

function thumbSrc(item: GalleryLightboxItem): string | null {
	return item.imageUrl ?? null;
}

export function useGalleryLightbox() {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const [activeIndex, setActiveIndex] = useState<number | null>(null);

	const open = useCallback((index: number) => {
		setActiveIndex(index);
		dialogRef.current?.showModal();
	}, []);

	const close = useCallback(() => {
		dialogRef.current?.close();
	}, []);

	return { dialogRef, activeIndex, setActiveIndex, open, close };
}

/**
 * Native <dialog> lightbox for album `ImageItemDto` records — every API field
 * is listed when present; absent fields are omitted.
 */
export function GalleryLightbox({
	items,
	activeIndex,
	onActiveIndexChange,
	dialogRef,
	closeLabel,
	previousLabel,
	nextLabel,
	zoomInLabel,
	zoomOutLabel,
	metadataLabels,
	fallbackTitle,
}: GalleryLightboxProps) {
	const step = useCallback(
		(delta: number) => {
			onActiveIndexChange(
				activeIndex === null
					? activeIndex
					: (activeIndex + delta + items.length) % items.length,
			);
		},
		[activeIndex, items.length, onActiveIndexChange],
	);

	// Zoom feel: plain wheel (and trackpad pinch) zooms up to 3× (brochure
	// text becomes readable), double-click glides fitted ↔ 2×, a mouse drag
	// pans while zoomed, and the ± buttons step the same glide for keyboards
	// and touchpads without a wheel. Shared with the audio booklet reader so
	// both viewers feel identical.
	const {
		zoomLevel,
		viewportRef: zoomViewportRef,
		viewportProps: zoomViewportProps,
		cursorClass: zoomCursorClass,
		zoomIn,
		zoomOut,
		canZoomIn,
		canZoomOut,
	} = useGestureZoom({ resetKey: activeIndex });

	// The thumbnail rail follows the arrows/keys: whichever page becomes
	// active, its thumb glides into view instead of drifting off the strip.
	const thumbListRef = useRef<HTMLUListElement>(null);
	useEffect(() => {
		if (activeIndex === null) return;
		const active = thumbListRef.current?.querySelector('[aria-pressed="true"]');
		active?.scrollIntoView({
			behavior: prefersReducedMotion() ? "auto" : "smooth",
			block: "nearest",
			inline: "nearest",
		});
	}, [activeIndex]);

	useScrollLock(activeIndex !== null);

	const onDialogKeyDown = (event: React.KeyboardEvent<HTMLDialogElement>) => {
		const rtl = document.documentElement.dir === "rtl";
		if (event.key === (rtl ? "ArrowLeft" : "ArrowRight")) step(1);
		if (event.key === (rtl ? "ArrowRight" : "ArrowLeft")) step(-1);
		if (event.key === "+" || event.key === "=") zoomIn();
		if (event.key === "-") zoomOut();
	};

	// Backdrop clicks dispatch with the <dialog> itself as target; clicks on the
	// content hit inner elements — so this closes only clicks outside the card.
	const onDialogClick = (event: React.MouseEvent<HTMLDialogElement>) => {
		if (event.target === dialogRef.current) dialogRef.current?.close();
	};

	const item = activeIndex === null ? null : items[activeIndex];
	const collectionTitle = fallbackTitle ?? "";
	const headline = item?.caption ?? collectionTitle;
	const showDescription =
		Boolean(item?.description) && item?.description !== item?.caption;
	const showContext = Boolean(
		item?.context &&
			item.context !== headline &&
			(item.caption != null || item.context !== collectionTitle),
	);
	const showThumbs = items.length > 1 && items.some((entry) => thumbSrc(entry));
	// The side panel only earns its place when the item carries real
	// information; a bare caption (e.g. a brochure page number) renders as an
	// overlay on the media instead.
	const showPanel = Boolean(
		item && (hasMetadataRows(item) || showDescription || showContext),
	);
	const showNav = items.length > 1;
	// Iframe/external items have nothing to zoom.
	const showZoomControls = Boolean(item?.imageUrl);
	const zoomButtons = showZoomControls ? (
		<>
			<button
				type="button"
				onClick={zoomOut}
				disabled={!canZoomOut}
				aria-label={zoomOutLabel}
				className={cn(
					navButtonClass,
					"disabled:cursor-not-allowed disabled:opacity-40",
				)}
			>
				<MagnifyingGlassMinusIcon aria-hidden="true" className="size-4" />
			</button>
			<button
				type="button"
				onClick={zoomIn}
				disabled={!canZoomIn}
				aria-label={zoomInLabel}
				className={cn(
					navButtonClass,
					"disabled:cursor-not-allowed disabled:opacity-40",
				)}
			>
				<MagnifyingGlassPlusIcon aria-hidden="true" className="size-4" />
			</button>
		</>
	) : null;

	return (
		<dialog
			ref={dialogRef}
			onClose={() => onActiveIndexChange(null)}
			onKeyDown={onDialogKeyDown}
			onClick={onDialogClick}
			aria-label={headline}
			className="m-auto max-h-[98svh] w-[min(98vw,180rem)] border border-background/15 bg-foreground/60 text-background backdrop-blur-xl backdrop:bg-foreground/70 backdrop:backdrop-blur-sm"
		>
			{item && activeIndex !== null && (
				<div
					className={cn(
						"max-h-[inherit]",
						showPanel
							? "grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-1"
							: "flex flex-col",
					)}
				>
					<div className="flex min-h-0 flex-col">
						<div
							className={cn(
								"relative overflow-hidden",
								showPanel
									? "h-[52svh] short:h-[58svh] sm:h-[58svh] lg:h-[min(78svh,100%)] lg:min-h-[70svh]"
									: "h-[60svh] sm:h-[70svh] lg:h-[78svh]",
							)}
						>
							{item.imageUrl ? (
								<>
									{/* Ambient fill behind the letterboxed image. */}
									<NextImage
										key={`ambient-${item.id}`}
										src={item.imageUrl}
										alt=""
										aria-hidden
										fill
										sizes="96px"
										className="scale-110 object-cover opacity-40 blur-2xl"
										draggable={false}
									/>
									{/* Zoom scroll box: its child grows with the zoom level and
									    `fill` re-anchors to that child, so every edge of the
									    picture stays reachable by scrolling — the ambient blur
									    behind it stays outside at 1×. Sized rather than
									    transform-scaled so the scroll range is real and already
									    settled when the re-center effect runs; the double-click
									    glide re-runs that effect every frame, which is what
									    keeps it anchored. Its wheel / double-click / drag
								    gestures are pointer-only enhancements — every page stays
								    fully reachable without them. */}
									<div
										ref={zoomViewportRef}
										{...zoomViewportProps}
										className={cn(
											"absolute inset-0 overflow-auto",
											zoomCursorClass,
										)}
									>
										<div
											className="relative"
											style={{
												width: `${zoomLevel * 100}%`,
												height: `${zoomLevel * 100}%`,
											}}
										>
											<NextImage
												key={item.id}
												src={item.imageUrl}
												alt={item.alt ?? item.caption ?? collectionTitle}
												fill
												sizes="(max-width: 1023px) 98vw, 90vw"
												className="object-contain"
												draggable={false}
											/>
										</div>
									</div>
									{/* A child of the frame, not of the scrolled child, so the
									    mark can clamp to the VISIBLE corner of the picture —
									    zooming or panning can never scroll it out of view.
									    Lifted clear of the caption strip when that strip is the
									    one rendered over the media. */}
									<ImageWatermark
										contain={item.imageUrl}
										clearance={showPanel ? 0 : 40}
										zoom={zoomLevel}
										viewportRef={zoomViewportRef}
									/>
								</>
							) : item.embedUrl ? (
								<>
									<iframe
										title={item.caption ?? collectionTitle}
										src={item.embedUrl}
										className="absolute inset-0 size-full border-0"
										allowFullScreen
									/>
									<MediaMark className="bottom-12 z-20" />
								</>
							) : (
								<div className="flex size-full items-center justify-center p-6 text-center text-small text-background/70">
									{item.externalUrl ? (
										<a
											href={item.externalUrl}
											target="_blank"
											rel="noopener noreferrer"
											className="underline underline-offset-2"
										>
											{item.externalUrl}
										</a>
									) : null}
								</div>
							)}

							{!showPanel && (
								<>
									{zoomButtons ? (
										<div className="absolute top-3 start-3 z-10 flex gap-2">
											{zoomButtons}
										</div>
									) : null}
									<button
										type="button"
										onClick={() => dialogRef.current?.close()}
										aria-label={closeLabel}
										className={cn(navButtonClass, "absolute top-3 end-3 z-10")}
									>
										<XMarkIcon aria-hidden="true" className="size-4" />
									</button>

									{showNav && (
										<>
											<button
												type="button"
												onClick={() => step(-1)}
												aria-label={previousLabel}
												className={cn(
													navButtonClass,
													"absolute start-3 top-1/2 z-10 -translate-y-1/2",
												)}
											>
												<DirectionalIcon
													icon={ChevronLeftIcon}
													className="size-4"
												/>
											</button>
											<button
												type="button"
												onClick={() => step(1)}
												aria-label={nextLabel}
												className={cn(
													navButtonClass,
													"absolute end-3 top-1/2 z-10 -translate-y-1/2",
												)}
											>
												<DirectionalIcon
													icon={ChevronRightIcon}
													className="size-4"
												/>
											</button>
										</>
									)}

									{(headline || showNav) && (
										<div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-linear-to-t from-foreground/80 to-transparent px-4 pt-10 pb-3">
											<p className="truncate text-small text-background/90">
												{headline}
											</p>
											{showNav && (
												<span
													dir="ltr"
													className="shrink-0 text-label text-background/70 tabular-nums"
													aria-live="polite"
													aria-atomic="true"
												>
													{activeIndex + 1} / {items.length}
												</span>
											)}
										</div>
									)}
								</>
							)}
						</div>

						{showThumbs ? (
							<ul
								ref={thumbListRef}
								className="flex gap-2 overflow-x-auto border-t border-background/15 px-3 py-2.5 scrollbar-none sm:px-4"
							>
								{items.map((thumb, index) => {
									const src = thumbSrc(thumb);
									if (!src) return null;
									const isActive = index === activeIndex;

									return (
										<li key={thumb.id} className="w-16 shrink-0 sm:w-20">
											<button
												type="button"
												onClick={() => onActiveIndexChange(index)}
												aria-pressed={isActive}
												aria-label={thumb.caption ?? collectionTitle}
												className={cn(
													"relative block aspect-4/3 w-full overflow-hidden border transition-[border-color,opacity] duration-200",
													isActive
														? "border-background opacity-100"
														: "border-background/25 opacity-70 fine-hover:border-background/60 fine-hover:opacity-100",
												)}
											>
												<NextImage
													src={src}
													alt=""
													fill
													sizes="80px"
													className="object-cover"
												/>
											</button>
										</li>
									);
								})}
							</ul>
						) : null}
					</div>

					{showPanel && (
						<div className="flex min-h-0 flex-col gap-5 overflow-y-auto border-t border-background/15 p-5 lg:border-t-0 lg:border-s lg:p-6">
							<div className="flex items-center justify-end gap-3">
								<button
									type="button"
									onClick={() => dialogRef.current?.close()}
									aria-label={closeLabel}
									className={navButtonClass}
								>
									<XMarkIcon aria-hidden="true" className="size-4" />
								</button>
							</div>

							{headline && (
								<p className="font-heading text-h3 leading-snug font-bold text-balance">
									{headline}
								</p>
							)}

							{showDescription && item.descriptionHtml ? (
								// CMS description is Tiptap HTML — inject the sanitized
								// render so bold/color/highlight/spacing survive; prose
								// tokens retinted for the dark lightbox surface.
								<Prose
									className="text-small leading-relaxed text-background/70 [&_:is(h1,h2,h3,h4,h5,h6)]:font-semibold [&_:is(h1,h2,h3,h4,h5,h6)]:text-background [&_a]:text-background [&_a]:decoration-background/40 fine-hover:[&_a]:decoration-background [&_blockquote]:border-background/25 [&_blockquote]:text-background/70 [&_code]:bg-background/10 [&_code]:text-background [&_figcaption]:text-background/60 [&_hr]:border-background/25 [&_li::marker]:text-background/60 [&_strong]:text-background"
									// biome-ignore lint/security/noDangerouslySetInnerHtml: descriptionHtml is sanitized by renderRichText during resolve (sanitize-html allowlist) — never raw CMS markup.
									dangerouslySetInnerHTML={{
										__html: item.descriptionHtml,
									}}
								/>
							) : showDescription ? (
								<p className="text-justify text-small leading-relaxed text-background/70">
									{item.description}
								</p>
							) : null}

							{hasMetadataRows(item) && (
								<dl className="border-y border-background/15 divide-y divide-background/15">
									{item.sortOrder != null && (
										<MetadataRow label={metadataLabels.sortOrder}>
											{item.sortOrder}
										</MetadataRow>
									)}
									{hasDimensions(item) && (
										<MetadataRow label={metadataLabels.dimensions}>
											{item.widthPx} × {item.heightPx}
										</MetadataRow>
									)}
									{item.aspectRatio != null && (
										<MetadataRow label={metadataLabels.aspectRatio}>
											{formatAspectRatio(item.aspectRatio)}
										</MetadataRow>
									)}
									{item.humanReadableSize && (
										<MetadataRow label={metadataLabels.fileSize}>
											{item.humanReadableSize}
										</MetadataRow>
									)}
									{item.fileSizeBytes != null && (
										<MetadataRow label={metadataLabels.fileSizeBytes}>
											{formatFileSizeBytes(item.fileSizeBytes)}
										</MetadataRow>
									)}
									{item.mimeType && (
										<MetadataRow label={metadataLabels.mimeType}>
											{item.mimeType}
										</MetadataRow>
									)}
									{item.externalUrl && (
										<MetadataRow label={metadataLabels.externalUrl}>
											<a
												href={item.externalUrl}
												target="_blank"
												rel="noopener noreferrer"
												className="break-all underline underline-offset-2"
											>
												{item.externalUrl}
											</a>
										</MetadataRow>
									)}
									{item.embedUrl && (
										<MetadataRow label={metadataLabels.embedUrl}>
											<a
												href={item.embedUrl}
												target="_blank"
												rel="noopener noreferrer"
												className="break-all underline underline-offset-2"
											>
												{item.embedUrl}
											</a>
										</MetadataRow>
									)}
								</dl>
							)}

							{showContext && (
								<p className="label text-background/65">{item.context}</p>
							)}

							<div className="mt-auto flex items-center gap-2 pt-2">
								<button
									type="button"
									onClick={() => step(-1)}
									aria-label={previousLabel}
									className={navButtonClass}
								>
									<DirectionalIcon icon={ChevronLeftIcon} className="size-4" />
								</button>
								<button
									type="button"
									onClick={() => step(1)}
									aria-label={nextLabel}
									className={navButtonClass}
								>
									<DirectionalIcon icon={ChevronRightIcon} className="size-4" />
								</button>
								{zoomButtons ? (
									<>
										<span
											aria-hidden
											className="mx-1 h-5 w-px bg-background/20"
										/>
										{zoomButtons}
									</>
								) : null}
							</div>
						</div>
					)}
				</div>
			)}
		</dialog>
	);
}
