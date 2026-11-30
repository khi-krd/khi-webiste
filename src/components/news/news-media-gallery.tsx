"use client";

import { FilmIcon, MusicalNoteIcon, PlayIcon } from "@heroicons/react/24/solid";
import { useNewsPostLightbox } from "@/components/news/news-post-lightbox";
import { Image } from "@/components/ui/image";
import { cn } from "@/lib/utils";
import type { MediaItem } from "@/types/media";

type NewsMediaGalleryProps = {
	items: MediaItem[];
	title: string;
	articleTitle: string;
};

function thumbnailSrc(item: MediaItem): string {
	if (item.kind === "IMAGE") {
		return item.url;
	}

	return (
		item.thumbnailUrl ?? (item.kind === "AUDIO" ? "/menu/5.jpg" : item.url)
	);
}

function MediaKindBadge({ kind }: { kind: MediaItem["kind"] }) {
	if (kind === "IMAGE") return null;

	return (
		<span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-foreground/28">
			<span className="inline-flex size-10 scale-90 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_12px_32px_-10px_rgb(0_0_0/0.55)] ring-1 ring-primary-foreground/30 transition-[transform] duration-300 ease-out group-fine:scale-100 motion-reduce:scale-100 motion-reduce:transition-none">
				{kind === "VIDEO" ? (
					<PlayIcon className="size-4 translate-x-0.5" aria-hidden />
				) : (
					<MusicalNoteIcon className="size-3.5" aria-hidden />
				)}
			</span>
		</span>
	);
}

export function NewsMediaGallery({
	items,
	title,
	articleTitle,
}: NewsMediaGalleryProps) {
	const { openGalleryItem } = useNewsPostLightbox();

	if (items.length === 0) return null;

	return (
		// Vertical rhythm (top spacing / hairlines) is owned by the parent section.
		<div>
			<h2 className="label font-medium text-foreground">
				<span aria-hidden="true" className="me-2">
					{"//"}
				</span>
				{title}
			</h2>

			<ul className="mt-4 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:gap-3">
				{items.map((item, index) => {
					const label = item.caption ?? articleTitle;

					return (
						<li key={`${item.kind}-${item.url}-${item.sortOrder}`}>
							<button
								type="button"
								onClick={() => openGalleryItem(index)}
								aria-label={label}
								className={cn(
									"group relative block w-full overflow-hidden border border-border bg-sunken sm:w-60",
									"cursor-pointer transition-colors fine-hover:border-border-strong",
								)}
							>
								{item.kind === "IMAGE" || item.thumbnailUrl ? (
									<Image
										src={thumbnailSrc(item)}
										alt=""
										aspectRatio="square"
										sizes="(min-width: 640px) 240px, 50vw"
										className="border-0"
										imageClassName={cn(
											"brightness-[0.94] saturate-[0.9] transition-[filter,transform] duration-500",
											"group-fine:scale-[1.04] group-fine:brightness-100 group-fine:saturate-100",
										)}
									/>
								) : (
									<div className="relative flex aspect-square items-center justify-center bg-foreground text-background">
										{item.kind === "VIDEO" ? (
											<FilmIcon className="size-5" aria-hidden />
										) : (
											<MusicalNoteIcon className="size-5" aria-hidden />
										)}
									</div>
								)}
								<MediaKindBadge kind={item.kind} />
							</button>
						</li>
					);
				})}
			</ul>
		</div>
	);
}
