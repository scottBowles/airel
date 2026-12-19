<script lang="ts">
	// The ship's window: the view out, in orbit, with the console beneath it. Every other screen
	// is projected on the glass, one at a time, from the console's keys. System is the chart,
	// drawn by the same 3D view as the window: it comes up framed on the glass, then fills it.
	// Chronicle, Database and Kozmo are the app's own pages, drawn by the page that holds the
	// window. Search is typed on the console, and what it finds shows on the glass.
	//
	// On a phone the view loads smaller maps and fewer belt rocks, as the full set can run the
	// phone out of GPU memory.
	import { Canvas } from '@threlte/core';
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import { NeutralToneMapping } from 'three';
	import type { MapSize } from '$lib/system/assets';
	import type { Pin } from '$lib/system/geo';
	import { stopById } from '$lib/system/route';
	import RouteSheet from '$lib/system/RouteSheet.svelte';
	import SystemView from '$lib/system/SystemView.svelte';
	import Glass from './Glass.svelte';
	import SearchResults from './SearchResults.svelte';
	import ShipConsole from './ShipConsole.svelte';
	import { STATIONS, type PageStation, type Station } from './stations';

	type Props = {
		/** Map size for the body in focus. By default full, or mid on a phone. */
		focusMaps?: MapSize;
		/** The body the ship is in orbit round. */
		ship?: string;
		/** The station on the glass, or null for the window. */
		station: Station | null;
		/** Asks for a station, or null for the window: the page holding the window sets it. */
		onstation: (next: Station | null) => void;
		/** Draws one of the app's pages on the glass. */
		screen: Snippet<[PageStation]>;
	};
	let { focusMaps, ship = 'magmus', station, onstation, screen: page }: Props = $props();

	// A phone or small tablet: a touch screen, or a narrow window.
	const phone = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse), (max-width: 760px)').matches;
	const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const mapsInFocus = $derived(focusMaps ?? (phone ? 'mid' : 'full'));

	let rate = $state(1);
	let focus = $state<string | null>(null);
	let labels = $state(true);
	let selected = $state<Pin | null>(null);
	let menu = $state(false);
	let hidden = $state(false);
	let query = $state('');
	/** Where Search was opened from: putting it away goes back there. */
	let from: Station | null = null;
	let results = $state<SearchResults>();

	const current = $derived(stopById(focus));
	const shipAt = $derived(stopById(ship));
	/** What's projected on the glass: Search or a page (System is drawn by the view itself). */
	const onGlass = $derived(station === 'system' ? null : station);

	function press(s: Station) {
		menu = false;
		if (s === station) {
			onstation(s === 'search' ? from : null);
		} else {
			if (s === 'search') from = station;
			onstation(s);
		}
	}

	function go(id: string | null) {
		focus = id;
		selected = null;
		menu = false;
	}
	// Tapping a label in the view changes the focus too: close any readout from the last body.
	$effect(() => {
		void focus;
		selected = null;
	});
	$effect(() => {
		if (station !== 'system') untrack(() => ((menu = false), (selected = null)));
	});

	// ── System on the glass ──
	// The window and the chart are one 3D view, so the change between them is drawn over stills
	// of it: up, the window is held still behind while the chart comes up inside the frame and
	// then fills the glass; down, the chart is held still over the window, shrinks to the frame
	// and fades. The view underneath cuts between them at once.
	let sv = $state<SystemView>();
	let under = $state<HTMLDivElement>();
	let over = $state<HTMLDivElement>();
	let trace = $state<SVGRectElement>();
	let view = $state<'chart' | 'window'>('window');
	/** System on the glass: off, framed (coming up), or filling the glass. */
	let sys = $state<'off' | 'framed' | 'full'>('off');
	/** The chart is waiting, unseen, for its frame to draw. */
	let rising = $state(false);

	let seq = 0;
	let timers: ReturnType<typeof setTimeout>[] = [];
	const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms));
	function settle() {
		timers.forEach(clearTimeout);
		timers = [];
		under?.replaceChildren();
		over?.replaceChildren();
	}
	onDestroy(settle);

	/** A still of the view as it is, or null if no frame comes soon (a hidden tab). */
	function still(): Promise<HTMLCanvasElement | null> {
		if (!sv) return Promise.resolve(null);
		return Promise.race([sv.snapshot(), new Promise<null>((r) => setTimeout(() => r(null), 250))]);
	}

	$effect(() => {
		const on = station === 'system';
		untrack(() => (on ? openSystem() : closeSystem()));
	});

	async function openSystem() {
		if (sys !== 'off') return;
		const n = ++seq;
		settle();
		if (reduced) {
			view = 'chart';
			sys = 'full';
			return;
		}
		const shot = await still();
		if (n !== seq) return;
		if (shot) under?.append(shot);
		rising = !!shot;
		view = 'chart';
		sys = 'framed';
		drawTrace();
		// Timed with the screens on the glass: the frame draws, then what's on it arrives.
		later(() => (rising = false), 420);
		later(() => (sys = 'full'), 950);
		later(() => under?.replaceChildren(), 1450);
	}

	async function closeSystem() {
		if (sys === 'off') return;
		const n = ++seq;
		const wasFramed = sys === 'framed';
		settle();
		if (reduced) {
			view = 'window';
			sys = 'off';
			return;
		}
		const shot = await still();
		if (n !== seq) return;
		view = 'window';
		sys = 'off';
		rising = false;
		if (!shot || !over) return;
		// Shrinks to the frame the next screen comes up in, or the System frame for none.
		shot.classList.toggle('framed', wasFramed);
		over.classList.toggle('to-page', station !== null);
		over.append(shot);
		void shot.offsetWidth;
		shot.classList.add('going');
		later(() => over?.replaceChildren(), 720);
	}

	function drawTrace() {
		const r = trace;
		const box = r?.ownerSVGElement?.getBoundingClientRect();
		if (!r || !box) return;
		const len = 2 * (box.width + box.height);
		r.style.strokeDasharray = `${len}`;
		r.animate(
			[
				{ strokeDashoffset: len, opacity: 1 },
				{ strokeDashoffset: 0, opacity: 1, offset: 0.75 },
				{ strokeDashoffset: 0, opacity: 0 }
			],
			{ duration: 700, delay: 180, easing: 'ease-in-out', fill: 'backwards' }
		);
	}

	// ── Hidden ──
	// Everything but the view slides or fades away; a tap on the view (not a drag) brings it back.
	let root = $state<HTMLDivElement>();
	$effect(() => {
		const el = root;
		if (!el) return;
		let down: [number, number] | null = null;
		const start = (e: PointerEvent) => (down = [e.clientX, e.clientY]);
		const end = (e: PointerEvent) => {
			if (!hidden || !down) return;
			const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]);
			down = null;
			if (moved < 10 && !(e.target as Element).closest('button, a, input, label')) hidden = false;
		};
		el.addEventListener('pointerdown', start);
		el.addEventListener('pointerup', end);
		return () => {
			el.removeEventListener('pointerdown', start);
			el.removeEventListener('pointerup', end);
		};
	});

	const labelOf = (k: string) => STATIONS.find((s) => s.id === k)?.label ?? k;
</script>

<div
	class="ship-view"
	class:stowed={hidden}
	class:sys-framed={sys === 'framed'}
	class:sys-full={sys === 'full'}
	class:rising
	class:paged={onGlass !== null}
	bind:this={root}
>
	<div class="stills" bind:this={under} aria-hidden="true"></div>
	<div class="scene">
		<Canvas toneMapping={NeutralToneMapping} dpr={[1, phone ? 1.5 : 2]}>
			<SystemView
				bind:this={sv}
				cut
				{rate}
				bind:focus
				{labels}
				{view}
				{ship}
				focusMaps={mapsInFocus}
				lite={phone}
				onpin={(p) => (selected = p)}
			/>
		</Canvas>
	</div>
	<div class="stills over" bind:this={over} aria-hidden="true"></div>

	<!-- The System frame: drawn as the chart comes up, gone once it fills the glass. -->
	<div class="sys-frame" aria-hidden="true">
		<svg><rect bind:this={trace} x="0" y="0" width="100%" height="100%" rx="10" ry="10" /></svg>
	</div>

	<div class="hud">
		{#if station === null && sys === 'off'}
			<header class="title window-title">
				<div class="kicker">Viewscreen</div>
				<div class="name">In orbit · {shipAt?.name}</div>
			</header>
		{/if}
		{#if sys !== 'off'}
			<!-- Where you're looking is also where you change it: the name opens the route. -->
			<header class="title chart-head">
				{#if current}
					<button type="button" class="kicker back" onclick={() => go(null)} aria-label="Back to the whole system"
						><span aria-hidden="true">‹</span> System</button
					>
				{:else}
					<div class="kicker">The Airel system</div>
				{/if}
				<button type="button" class="name pick" onclick={() => (menu = !menu)} aria-expanded={menu} aria-haspopup="dialog">
					{current ? current.name : 'Overview'}<span class="chev" aria-hidden="true"></span>
				</button>
			</header>
		{/if}
		{#if menu && sys !== 'off'}
			<RouteSheet {focus} {ship} ongo={go} onclose={() => (menu = false)} />
		{/if}
		{#if selected && (station === null || station === 'system')}
			<aside class="readout">
				<div class="kicker">{current?.name} · {selected.lat.toFixed(1)}°, {selected.lon.toFixed(1)}°</div>
				<h2>{selected.name}</h2>
				<p>
					Position: <strong>{selected.confidence}</strong>
					{#if selected.confidence === 'lore'}(fixed by the session logs){:else if selected.confidence === 'layout'}(area from the logs){:else}(not
						in the lore yet){/if}
				</p>
				<button type="button" class="btn" onclick={() => (selected = null)}>Close</button>
			</aside>
		{/if}
	</div>

	<Glass shown={onGlass} label={labelOf}>
		{#snippet screen(k)}
			{#if k === 'search'}
				<SearchResults bind:this={results} {query} />
			{:else}
				{@render page(k)}
			{/if}
		{/snippet}
	</Glass>

	<ShipConsole
		{station}
		{rate}
		{labels}
		{hidden}
		bind:query
		onstation={press}
		onrate={(r) => (rate = r)}
		onlabels={() => (labels = !labels)}
		onhide={() => ((hidden = true), (menu = false))}
		onsubmit={() => results?.openFirst()}
	/>
</div>

<style>
	.ship-view {
		/* The console's height, unfolded and folded (see ShipConsole), and the glass above it. */
		--console-h: calc(111px + env(safe-area-inset-bottom, 0px));
		--console-folded-h: calc(77px + env(safe-area-inset-bottom, 0px));
		--glass-top: 8px;
		--glass-side: max(8px, env(safe-area-inset-left, 0px));
		--glass-bottom: calc(var(--console-folded-h) + 8px);
		--frame-sys: inset(var(--glass-top) var(--glass-side) calc(var(--console-h) + 8px) var(--glass-side) round 10px);
		--frame-page: inset(var(--glass-top) var(--glass-side) var(--glass-bottom) var(--glass-side) round 10px);
		--ease: cubic-bezier(0.3, 0.7, 0.2, 1);
		--ink: #e8e4d8;
		--dim: #9b97a8;
		--amber: #e8b45a;
		--amber-hi: #ffd58a;
		--line: #3a3d52;
		position: relative;
		flex: 1;
		height: 100%;
		min-height: 0;
		overflow: hidden;
		background: #03040a;
		color: var(--ink);
		font: 13px/1.4 var(--font-mono, ui-monospace, 'SFMono-Regular', Menlo, monospace);
		-webkit-tap-highlight-color: transparent;
	}

	/* The view itself: the window, or the chart. */
	.scene {
		position: absolute;
		inset: 0;
		z-index: 1;
		background: radial-gradient(ellipse at center, #0b0d18 0%, #03040a 70%);
		transition:
			clip-path 0.42s var(--ease),
			opacity 0.3s ease;
	}
	/* The chart comes up inside the System frame, then fills the glass, running on under the
	   console (which sits over it), so hiding the console never shows the window behind. */
	.sys-framed .scene {
		clip-path: var(--frame-sys);
	}
	.sys-full .scene {
		clip-path: inset(0 0 0 0 round 0);
	}
	.rising .scene {
		opacity: 0;
		transition: none;
	}

	.stills {
		position: absolute;
		inset: 0;
		z-index: 0;
		pointer-events: none;
	}
	.stills.over {
		z-index: 2;
	}
	/* The view draws on a clear canvas, so its stills get the scene's background. */
	.stills :global(canvas) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		background: radial-gradient(ellipse at center, #0b0d18 0%, #03040a 70%);
	}
	/* The chart going: it shrinks to the frame and fades. */
	.over :global(canvas) {
		clip-path: inset(0 0 0 0 round 0);
	}
	.over :global(canvas.framed) {
		clip-path: var(--frame-sys);
	}
	.over :global(canvas.going) {
		clip-path: var(--frame-sys);
		opacity: 0;
		transition:
			clip-path 0.42s var(--ease),
			opacity 0.25s ease 0.42s;
	}
	.over:global(.to-page) :global(canvas.going) {
		clip-path: var(--frame-page);
	}

	.sys-frame {
		position: absolute;
		z-index: 3;
		top: var(--glass-top);
		left: var(--glass-side);
		right: var(--glass-side);
		bottom: calc(var(--console-h) + 8px);
		pointer-events: none;
	}
	/* The frame's edge, as on the glass's other screens, while the chart is framed. */
	.sys-frame::before {
		content: '';
		position: absolute;
		inset: 0;
		border: 1px solid rgba(255, 176, 0, 0.24);
		border-radius: 10px;
		opacity: 0;
		transition: opacity 0.2s;
	}
	.sys-framed .sys-frame::before {
		opacity: 1;
		transition: opacity 0.3s 0.42s;
	}
	.sys-frame svg {
		position: absolute;
		inset: -1px;
		width: calc(100% + 2px);
		height: calc(100% + 2px);
		overflow: visible;
	}
	.sys-frame rect {
		fill: none;
		stroke: #ffb000;
		stroke-width: 1.4;
		opacity: 0;
	}

	/* Above the planets' labels and the stills; below the glass (32) and the console (40). */
	.hud {
		position: absolute;
		inset: 0;
		z-index: 30;
		pointer-events: none;
		transition: opacity 0.3s;
	}
	.hud > :global(*) {
		pointer-events: auto;
	}
	.stowed .hud {
		opacity: 0;
	}
	.stowed .hud > :global(*) {
		pointer-events: none;
	}
	.title {
		position: absolute;
		top: 12px;
		left: max(14px, env(safe-area-inset-left, 0px));
		pointer-events: none !important;
		text-shadow: 0 0 4px #000;
		animation: arrive 0.32s var(--ease) both;
	}
	/* Once whatever was on the glass has gone. */
	.window-title {
		animation-delay: 0.45s;
	}
	/* In the frame as the chart comes up, then up in the corner as it fills the glass. */
	.chart-head {
		transform: translate(calc(var(--glass-side) + 4px), calc(var(--glass-top) + 2px));
		transition: transform 0.42s var(--ease);
		animation-delay: 0.5s;
	}
	.sys-full .chart-head {
		transform: none;
	}
	.chart-head :global(button) {
		pointer-events: auto;
	}
	@keyframes arrive {
		from {
			opacity: 0;
			translate: 0 7px;
		}
	}
	.kicker {
		font-size: 10.5px;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--amber);
	}
	.name {
		font-size: 18px;
		font-weight: 600;
		letter-spacing: 0.02em;
	}
	.hud :global(.route-sheet) {
		--sheet-top: 68px;
		--sheet-left: max(10px, env(safe-area-inset-left, 0px));
		--sheet-max-h: calc(100% - 68px - var(--console-h) - 12px);
	}
	.back {
		display: flex;
		width: fit-content;
		align-items: center;
		gap: 5px;
		min-height: 32px;
		margin: -10px 0 -2px -6px;
		padding: 0 10px 0 6px;
		border: 0;
		background: none;
		color: var(--amber-hi);
		font-family: inherit;
		font-size: 12.5px;
		letter-spacing: 0.02em;
		text-transform: none;
		cursor: pointer;
	}
	.back span {
		font-size: 20px;
		line-height: 0;
		margin-top: -2px;
	}
	.back:hover {
		color: #fff;
	}
	.pick {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		margin: -6px 0 0 -8px;
		padding: 6px 8px;
		border: 0;
		border-radius: 6px;
		background: none;
		color: inherit;
		font-family: inherit;
		text-shadow: inherit;
		cursor: pointer;
	}
	.pick:hover {
		background: #e8b45a14;
	}
	.chev {
		width: 7px;
		height: 7px;
		border-right: 1.5px solid var(--amber);
		border-bottom: 1.5px solid var(--amber);
		transform: rotate(45deg) translateY(-3px);
	}
	.readout {
		position: absolute;
		left: 50%;
		bottom: calc(var(--console-h) + 10px);
		translate: -50% 0;
		width: min(340px, calc(100% - 24px));
		padding: 14px 16px;
		border: 1px solid #e8b45a66;
		border-radius: 8px;
		background: #0a0c16eb;
	}
	.readout h2 {
		margin: 4px 0 8px;
		font-size: 17px;
	}
	.readout p {
		margin: 0 0 10px;
	}
	.btn {
		font: 500 13px/1 inherit;
		font-family: inherit;
		min-height: 40px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 6px;
		background: #0b0d18e0;
		color: inherit;
		cursor: pointer;
	}
	@media (prefers-reduced-motion: reduce) {
		.scene,
		.chart-head,
		.hud {
			transition: none;
		}
		.title {
			animation: none;
		}
	}
</style>
