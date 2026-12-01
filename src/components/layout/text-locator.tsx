"use client";

import { useCallback, useEffect, useState } from "react";

const PARAM = "hl";
const OUTLINE = "2px solid #f59e0b";
const RING = "0 0 0 4px rgb(245 158 11 / 0.28)";
const SCAN_INTERVAL_MS = 600;
const SCAN_ATTEMPTS = 8;

/**
 * Dashboard "view on site" helper. The texts editor opens a page as
 * `/<locale>/<route>?hl=<the saved text>`; this component finds the elements
 * rendering that text, outlines them and scrolls the first into view.
 *
 * Matching: exact element text first, then the deepest element containing it
 * (handles values split across inline nodes), then the longest literal chunk
 * around ICU placeholders ({count} etc.) whose rendered text never equals the
 * stored template. Async content is retried a few times before giving up.
 */
export function TextLocator() {
	const [query, setQuery] = useState("");
	const [found, setFound] = useState<number | null>(null);

	const unmark = useCallback(() => {
		document.querySelectorAll("[data-hl-mark]").forEach((el) => {
			const e = el as HTMLElement;
			e.style.outline = "";
			e.style.outlineOffset = "";
			e.style.borderRadius = "";
			e.style.boxShadow = "";
			e.removeAttribute("data-hl-mark");
		});
	}, []);

	const clear = useCallback(() => {
		unmark();
		setFound(null);
		setQuery("");
		const url = new URL(window.location.href);
		url.searchParams.delete(PARAM);
		window.history.replaceState(null, "", url.toString());
	}, [unmark]);

	const scan = useCallback(
		(q: string) => {
			unmark();
			const targets = matches(q);
			if (targets.length === 0) return 0;
			for (const el of targets) {
				el.style.outline = OUTLINE;
				el.style.outlineOffset = "2px";
				el.style.borderRadius = "4px";
				el.style.boxShadow = RING;
				el.setAttribute("data-hl-mark", "");
			}
			targets[0].scrollIntoView({ block: "center", behavior: "smooth" });
			return targets.length;
		},
		[unmark],
	);

	useEffect(() => {
		const q = new URLSearchParams(window.location.search).get(PARAM)?.trim();
		if (!q) return;
		setQuery(q);

		let attempts = 0;
		const tick = () => {
			attempts += 1;
			const n = scan(q);
			if (n > 0) {
				setFound(n);
				return;
			}
			if (attempts < SCAN_ATTEMPTS) {
				timer = window.setTimeout(tick, SCAN_INTERVAL_MS);
			} else {
				setFound(0);
			}
		};
		let timer = window.setTimeout(tick, 700);
		return () => {
			window.clearTimeout(timer);
			clear();
		};
	}, [scan, clear]);

	if (query === "" || found === null) return null;

	return (
		<div
			role="status"
			className="fixed bottom-4 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-3 rounded-full border border-amber-500/40 bg-background/95 px-4 py-2 text-sm shadow-lg backdrop-blur"
		>
			<span className="inline-block size-2 rounded-full bg-amber-500" />
			<span>
				{found > 0
					? `دەقی دۆزراوە — ${found} شوێن`
					: "ئەم دەقە لەم لاپەڕەدا نەدۆزرایەوە"}
			</span>
			<button
				type="button"
				onClick={clear}
				className="rounded-full border border-border px-2 py-0.5 text-xs text-muted hover:bg-muted"
			>
				داخستن
			</button>
		</div>
	);
}

/** Deepest elements whose own text matches the query (or its literals). */
function matches(query: string): HTMLElement[] {
	const q = query.trim();
	if (!q) return [];
	const probe = longestLiteral(q);

	const exact: HTMLElement[] = [];
	const contains: HTMLElement[] = [];
	const walker = document.createTreeWalker(
		document.body,
		NodeFilter.SHOW_ELEMENT,
	);
	let node = walker.nextNode();
	while (node) {
		const el = node as HTMLElement;
		if (el.closest("script,style,noscript,[data-hl-ignore]") === null) {
			const text = (el.textContent ?? "").trim();
			if (text === q) exact.push(el);
			else if (probe && text.includes(probe)) contains.push(el);
		}
		node = walker.nextNode();
	}

	if (exact.length) return deepest(exact);
	if (contains.length) return deepest(contains).slice(0, 3);
	return [];
}

/** Keep only elements with no matched descendant — the tightest boxes. */
function deepest(els: HTMLElement[]): HTMLElement[] {
	const set = new Set(els);
	return els.filter(
		(el) =>
			![...el.querySelectorAll("*")].some((c) => set.has(c as HTMLElement)),
	);
}

/**
 * ICU placeholders render differently than the stored template — fall back to
 * the longest literal run so `{count} ئەنجام` can still locate "٥ ئەنجام".
 */
function longestLiteral(q: string): string | null {
	if (q.length <= 24 && !q.includes("{")) return q;
	const literal = q
		.split(/\{[^}]*\}/)
		.map((s) => s.trim())
		.filter(Boolean)
		.sort((a, b) => b.length - a.length)[0];
	return literal && literal.length >= 4 ? literal : q.length <= 80 ? q : null;
}
