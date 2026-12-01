"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Click-to-zoom for rich-page images marked `data-lightbox`. Delegated from
 * the document root so one listener covers every image; Escape / click /
 * scroll closes. Renders nothing until opened.
 */
export function RichLightbox() {
	const [src, setSrc] = useState<string | null>(null);
	const [alt, setAlt] = useState("");
	const close = useCallback(() => setSrc(null), []);

	useEffect(() => {
		const onClick = (e: MouseEvent) => {
			const img = (e.target as HTMLElement).closest?.(
				".rc-img[data-lightbox] > img",
			) as HTMLImageElement | null;
			if (img) {
				e.preventDefault();
				setSrc(img.currentSrc || img.src);
				setAlt(img.alt ?? "");
			}
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") setSrc(null);
		};
		document.addEventListener("click", onClick);
		document.addEventListener("keydown", onKey);
		return () => {
			document.removeEventListener("click", onClick);
			document.removeEventListener("keydown", onKey);
		};
	}, []);

	if (!src) return null;
	return createPortal(
		<div
			className="rc-lightbox"
			role="dialog"
			aria-modal="true"
			aria-label={alt}
			onClick={close}
			onKeyDown={(e) => e.key === "Escape" && close()}
		>
			{/* biome-ignore lint/performance/noImgElement: arbitrary CMS asset at unknown ratio — the overlay needs the file's own box, not next/image's fixed frame. */}
			<img src={src} alt={alt} />
		</div>,
		document.body,
	);
}
