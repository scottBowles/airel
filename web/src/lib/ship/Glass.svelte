<script lang="ts" generics="K extends string">
	// A screen projected on the window's glass. Coming up, its outline draws in, the glass behind
	// it frosts, and what's on it arrives; going off, it fades and the glass clears. One screen to
	// another wipes across inside the frame, a bright line leading. Where it sits on the glass is
	// set by the window (--glass-top, --glass-side, --glass-bottom).
	import type { Snippet } from 'svelte';
	import { onDestroy, untrack } from 'svelte';

	type Props = {
		/** What's on the glass, or null for nothing. */
		shown: K | null;
		/** Draws one screen. */
		screen: Snippet<[K]>;
		/** Its name, for assistive tech. */
		label?: (k: K) => string;
	};
	let { shown, screen, label }: Props = $props();

	const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const ms = (n: number) => (reduced ? 0 : n);

	/** The screen being drawn, the one wiping off, and the stage of the glass. */
	let current = $state<K | null>(null);
	let old = $state<K | null>(null);
	let open = $state(false);
	let entering = $state(false);
	let wiping = $state(false);
	let timers: ReturnType<typeof setTimeout>[] = [];
	let panel = $state<HTMLDivElement>();
	let rect = $state<SVGRectElement>();

	function later(fn: () => void, n: number) {
		timers.push(setTimeout(fn, ms(n)));
	}
	function clear() {
		timers.forEach(clearTimeout);
		timers = [];
	}
	onDestroy(clear);

	function trace() {
		if (reduced || !panel || !rect) return;
		const len = 2 * (panel.clientWidth + panel.clientHeight);
		rect.style.strokeDasharray = `${len}`;
		rect.animate(
			[
				{ strokeDashoffset: len, opacity: 1 },
				{ strokeDashoffset: 0, opacity: 1, offset: 0.75 },
				{ strokeDashoffset: 0, opacity: 0 }
			],
			{ duration: 700, delay: 180, easing: 'ease-in-out', fill: 'backwards' }
		);
	}

	$effect(() => {
		const next = shown;
		untrack(() => show(next));
	});
	function show(next: K | null) {
		const prev = current;
		if (next === prev && open === (next !== null)) return;
		clear();
		if (next !== null && prev !== null && open) {
			// One screen to another: a refresh wipes across, inside the frame.
			old = prev;
			current = next;
			// What's on it arrives with the wipe, not after it.
			entering = false;
			wiping = !reduced;
			later(() => {
				old = null;
				wiping = false;
			}, 420);
		} else if (next !== null) {
			old = null;
			current = next;
			open = true;
			entering = false;
			requestAnimationFrame(() => {
				entering = true;
				trace();
			});
		} else {
			// Off: it fades, then the glass is clear.
			open = false;
			entering = false;
			later(() => {
				if (!open) current = null;
			}, 500);
		}
	}
</script>

<div class="glass" class:open class:entering class:wiping bind:this={panel} role="region" aria-label={current && label ? label(current) : undefined}>
	<svg class="trace" aria-hidden="true"><rect bind:this={rect} x="0" y="0" width="100%" height="100%" rx="10" ry="10" /></svg>
	<div class="frost"></div>
	{#if old !== null}
		{#key old}
			<div class="pin old" aria-hidden="true">{@render screen(old)}</div>
		{/key}
	{/if}
	{#if current !== null}
		{#key current}
			<div class="pin">{@render screen(current)}</div>
		{/key}
	{/if}
	<i class="scan" aria-hidden="true"></i>
</div>

<style>
	.glass {
		--mv:
			top 0.42s cubic-bezier(0.3, 0.7, 0.2, 1), left 0.42s cubic-bezier(0.3, 0.7, 0.2, 1),
			right 0.42s cubic-bezier(0.3, 0.7, 0.2, 1), bottom 0.42s cubic-bezier(0.3, 0.7, 0.2, 1);
		position: absolute;
		z-index: 32;
		top: var(--glass-top, 8px);
		left: var(--glass-side, 8px);
		right: var(--glass-side, 8px);
		bottom: var(--glass-bottom, 80px);
		visibility: hidden;
		pointer-events: none;
		transition:
			visibility 0s 0.5s,
			var(--mv);
	}
	.glass.open {
		visibility: visible;
		pointer-events: auto;
		transition: var(--mv);
	}
	.trace {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
		pointer-events: none;
		z-index: 2;
	}
	.trace rect {
		fill: none;
		stroke: #ffb000;
		stroke-width: 1.4;
		opacity: 0;
	}
	.frost {
		position: absolute;
		inset: 0;
		border-radius: 10px;
		border: 1px solid rgba(255, 176, 0, 0.24);
		background: rgba(8, 9, 14, 0.78);
		backdrop-filter: blur(16px) saturate(1.15);
		-webkit-backdrop-filter: blur(16px) saturate(1.15);
		opacity: 0;
		transition: opacity 0.25s ease 0.1s;
	}
	.open .frost {
		opacity: 1;
		transition: opacity 0.3s ease 0.42s;
	}
	.pin {
		position: absolute;
		inset: 0;
		border-radius: 10px;
		overflow: auto;
		overscroll-behavior: contain;
		scrollbar-width: none;
		opacity: 0;
		transition: opacity 0.14s;
	}
	.pin::-webkit-scrollbar {
		display: none;
	}
	.open .pin {
		opacity: 1;
		transition: opacity 0.01s 0.5s;
	}
	/* What's on the screen settles in just after the glass frosts. */
	.entering .pin:not(.old) > :global(*) {
		animation: arrive 0.32s cubic-bezier(0.2, 0.7, 0.2, 1) 0.5s both;
	}
	@keyframes arrive {
		from {
			opacity: 0;
			transform: translateY(7px);
		}
	}
	.pin.old {
		pointer-events: none;
		animation: wipe-old 0.4s ease-in-out both;
	}
	.wiping .pin:not(.old) {
		animation: wipe-new 0.4s ease-in-out both;
	}
	@keyframes wipe-new {
		from {
			clip-path: inset(0 0 100% 0);
		}
		to {
			clip-path: inset(0 0 0 0);
		}
	}
	@keyframes wipe-old {
		from {
			clip-path: inset(0 0 0 0);
		}
		to {
			clip-path: inset(100% 0 0 0);
		}
	}
	.scan {
		position: absolute;
		left: -2px;
		right: -2px;
		top: 0;
		height: 2px;
		background: #ffd58a;
		box-shadow: 0 0 12px 2px rgba(255, 176, 0, 0.7);
		opacity: 0;
		pointer-events: none;
		z-index: 3;
	}
	.wiping .scan {
		animation: scan 0.4s ease-in-out;
	}
	@keyframes scan {
		0% {
			top: 0;
			opacity: 1;
		}
		90% {
			opacity: 1;
		}
		100% {
			top: 100%;
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.glass,
		.frost,
		.pin {
			transition-duration: 0.01ms !important;
			transition-delay: 0s !important;
		}
		.entering .pin:not(.old) > :global(*),
		.pin.old,
		.wiping .pin:not(.old),
		.wiping .scan {
			animation: none;
		}
	}
</style>
