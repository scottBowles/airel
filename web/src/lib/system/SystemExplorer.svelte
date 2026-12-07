<script lang="ts">
	// The whole system as a page: the 3D view, plus controls that work on a phone. A bar along
	// the bottom (time, overview, places), a menu of every body, and a readout for a tapped
	// place. The controls fold away to leave just the view. A switch in the corner moves between
	// the chart (the system from outside) and the window (out of the ship, in orbit). On a phone it loads smaller maps
	// and fewer belt rocks, as the full set can run the phone out of GPU memory.
	import { Canvas } from '@threlte/core';
	import { untrack } from 'svelte';
	import { NeutralToneMapping } from 'three';
	import type { MapSize } from './assets';
	import { GONHIRRIM_MOONS } from './bodies';
	import type { Pin } from './geo';
	import SystemView from './SystemView.svelte';

	type Props = {
		/** Map size for the body in focus. By default full, or mid on a phone. */
		focusMaps?: MapSize;
		/** The chart, or the view out of the ship's window. */
		view?: 'chart' | 'window';
		/** The body the ship is in orbit round. */
		ship?: string;
	};
	let { focusMaps, view = $bindable('chart'), ship = 'magmus' }: Props = $props();

	// A phone or small tablet: a touch screen, or a narrow window.
	const phone = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse), (max-width: 760px)').matches;
	const mapsInFocus = $derived(focusMaps ?? (phone ? 'mid' : 'full'));

	type Stop = { id: string; name: string; kicker: string; dot: number; tint: string; moons?: boolean; belt?: boolean };
	/**
	 * Every body, in the order of the line it lies along: from the Yellow Sun out, through the
	 * belt, and in to the Red Sun. `dot` is its size on the route (px), `tint` its colour.
	 */
	const ROUTE: Stop[] = [
		{ id: 'yellow', name: 'Yellow Sun', kicker: 'A sun', dot: 14, tint: '#ffd36b' },
		{ id: 'magmus', name: 'Magmus', kicker: 'Yellow Sun', dot: 8, tint: '#ff8a3c' },
		{ id: 'felucia', name: 'Felucia', kicker: 'Yellow Sun', dot: 9, tint: '#c9a36a' },
		{ id: 'terran', name: 'Terran', kicker: 'Yellow Sun', dot: 10, tint: '#6aa6d8' },
		{ id: 'hyang-wan', name: 'Hyang Wan', kicker: 'Yellow Sun', dot: 9, tint: '#c8b090' },
		{ id: 'gonhirrim', name: 'Gonhirrim', kicker: 'Yellow Sun', dot: 13, tint: '#d0924e', moons: true },
		{ id: 'hielo', name: 'Hielo', kicker: 'In the belt', dot: 7, tint: '#bfe3f0', belt: true },
		{ id: 'chromium', name: 'Chromium', kicker: 'Between the suns', dot: 7, tint: '#9aa0aa' },
		{ id: 'mystra', name: 'Mystra', kicker: 'Red Sun', dot: 9, tint: '#b79ae0' },
		{ id: 'genussa', name: 'Genussa', kicker: 'Red Sun', dot: 10, tint: '#d99a70' },
		{ id: 'janus', name: 'Janus', kicker: 'Red Sun', dot: 9, tint: '#e0b070' },
		{ id: 'didymus', name: 'Didymus', kicker: 'Red Sun', dot: 7, tint: '#c98a62' },
		{ id: 'red', name: 'Red Sun', kicker: 'A sun', dot: 14, tint: '#ff5a3a' }
	];
	const MOON_STOPS = Object.entries(GONHIRRIM_MOONS).map(([id, m]) => ({ id, name: m.name, kicker: 'Moon of Gonhirrim' }));
	const ALL = [...ROUTE, ...MOON_STOPS];
	const RATES = [
		{ rate: 0, label: 'Pause' },
		{ rate: 1, label: '1×' },
		{ rate: 10, label: '10×' },
		{ rate: 100, label: '100×' }
	];

	let rate = $state(1);
	let focus = $state<string | null>(null);
	let labels = $state(true);
	let selected = $state<Pin | null>(null);
	let menu = $state(false);
	let folded = $state(false);
	/** Gonhirrim's moons, folded out on the route: open while it or a moon is in focus. */
	let moonsOpen = $state(false);
	$effect(() => {
		if (focus === 'gonhirrim' || MOON_STOPS.some((m) => m.id === focus)) moonsOpen = true;
	});
	const current = $derived(ALL.find((b) => b.id === focus));
	const shipAt = $derived(ALL.find((b) => b.id === ship));
	const outside = $derived(view === 'window');
	// Window and chart are two different things, a view out and a display, so the chart
	// powers on and off like an old set (over SystemView's own dimming of the picture).
	let boots = $state(0);
	let lastView = untrack(() => view);
	$effect(() => {
		if (view === 'chart' && lastView === 'window') boots++;
		lastView = view;
	});

	function go(id: string | null) {
		view = 'chart';
		focus = id;
		selected = null;
		menu = false;
	}
	// Tapping a label in the view changes the focus too: close any readout from the last body.
	$effect(() => {
		void focus;
		selected = null;
	});
</script>

<div class="explorer">
	<Canvas toneMapping={NeutralToneMapping} dpr={[1, phone ? 1.5 : 2]}>
		<SystemView {rate} bind:focus {labels} {view} {ship} focusMaps={mapsInFocus} lite={phone} onpin={(p) => (selected = p)} />
	</Canvas>
	{#key boots}
		<!-- Only on the chart: back out at the window, the scanlines are gone at once. -->
		{#if boots && !outside}<div class="boot" aria-hidden="true"></div>{/if}
	{/key}

	<header class="title">
		{#if outside}
			<div class="kicker">Viewscreen</div>
			<div class="name">In orbit · {shipAt?.name}</div>
		{:else}
			<!-- Where you're looking is also where you change it: the name opens the route. -->
			<div class="kicker">{current ? current.kicker : 'The Airel system'}</div>
			<div class="namerow">
				<!-- Looking at one body: a way straight back to the whole system, beside its name. -->
				{#if current}
					<button type="button" class="up" onclick={() => go(null)} aria-label="Back to the whole system"
						><span aria-hidden="true">‹</span> System</button
					>
				{/if}
				<button type="button" class="name pick" onclick={() => (menu = !menu)} aria-expanded={menu} aria-haspopup="dialog">
					{current ? current.name : 'Overview'}<span class="chev" aria-hidden="true"></span>
				</button>
			</div>
		{/if}
	</header>

	{#if menu && !outside}
		<div class="route-sheet" role="dialog" aria-label="Go to">
			<div class="sheet-head">
				<span>Go to</span>
				<button type="button" class="close" onclick={() => (menu = false)}>Close</button>
			</div>
			<button type="button" class="stop whole" class:on={focus === null} onclick={() => go(null)}>
				<span class="dot"><i class="system"></i></span>The whole system
			</button>
			<ol class="route">
				{#each ROUTE as b (b.id)}
					<li>
						{#if b.belt}<div class="belt">· · the belt · ·</div>{/if}
						<div class="row">
							<button type="button" class="stop" class:on={focus === b.id} onclick={() => go(b.id)}>
								<span class="dot"
									><i style:width="{b.dot}px" style:height="{b.dot}px" style:background={b.tint} class:sun={b.kicker === 'A sun'}
									></i></span
								>{b.name}
								{#if b.id === ship}<span class="here">◆ Ship</span>{/if}
							</button>
							{#if b.moons}
								<button type="button" class="moons-toggle" aria-expanded={moonsOpen} onclick={() => (moonsOpen = !moonsOpen)}>
									{MOON_STOPS.length} moons {moonsOpen ? '▴' : '▾'}
								</button>
							{/if}
						</div>
						{#if b.moons && moonsOpen}
							<ol class="moons">
								{#each MOON_STOPS as m (m.id)}
									<li><button type="button" class="stop moon" class:on={focus === m.id} onclick={() => go(m.id)}>{m.name}</button></li>
								{/each}
							</ol>
						{/if}
					</li>
				{/each}
			</ol>
		</div>
	{/if}

	<div class="views" role="group" aria-label="View">
		<button type="button" class:on={!outside} onclick={() => (view = 'chart')} aria-pressed={!outside}>Chart</button>
		<button type="button" class:on={outside} onclick={() => ((view = 'window'), (menu = false), (selected = null))} aria-pressed={outside}>
			View
		</button>
	</div>

	<!-- Everything along the bottom stacks upward, whatever height the bar wraps to. -->
	<div class="dock">
	{#if selected}
		<aside class="readout">
			<div class="kicker">{current?.name} · {selected.lat.toFixed(1)}°, {selected.lon.toFixed(1)}°</div>
			<h2>{selected.name}</h2>
			<p>
				Position: <strong>{selected.confidence}</strong>
				{#if selected.confidence === 'lore'}(fixed by the session logs){:else if selected.confidence === 'layout'}(area from the logs){:else}(not in the lore yet){/if}
			</p>
			<button type="button" class="btn" onclick={() => (selected = null)}>Close</button>
		</aside>
	{/if}

	{#if folded}
		<button type="button" class="btn unfold" onclick={() => (folded = false)} aria-label="Show controls">Controls</button>
	{:else}
		<nav class="bar" aria-label="Controls">
			<div class="rates" role="group" aria-label="Speed of time">
				{#each RATES as r (r.rate)}
					<button type="button" class="btn" class:on={rate === r.rate} onclick={() => (rate = r.rate)}>{r.label}</button>
				{/each}
			</div>
			{#if !outside}
				<label class="btn check"><input type="checkbox" bind:checked={labels} /> Labels</label>
			{/if}
			<button type="button" class="btn" onclick={() => ((folded = true), (menu = false))} aria-label="Hide controls">Hide</button>
		</nav>
	{/if}
	</div>
</div>

<style>
	.explorer {
		--ink: #e8e4d8;
		--dim: #9b97a8;
		--amber: #e8b45a;
		--amber-hi: #ffd58a;
		--panel: #0b0d18e0;
		--line: #3a3d52;
		position: relative;
		height: 100%;
		min-height: 0;
		flex: 1;
		overflow: hidden;
		background: radial-gradient(ellipse at center, #0b0d18 0%, #03040a 70%);
		color: var(--ink);
		font: 13px/1.4 var(--font-mono, ui-monospace, 'SFMono-Regular', Menlo, monospace);
		-webkit-tap-highlight-color: transparent;
	}
	/* The chart coming up on the glass, on SystemView's clock (8 s in all): as the window
	   frosts, a line runs out across it (0.45 to 0.9 s) and fades as the chart comes up; the
	   scanlines come with the chart and stay a good while before slowly fading. */
	.boot {
		position: absolute;
		inset: 0;
		z-index: 25;
		pointer-events: none;
		background: repeating-linear-gradient(to bottom, rgba(77, 232, 224, 0.08) 0 1px, transparent 1px 3px);
		opacity: 0;
		animation: boot 8s linear forwards;
	}
	.boot::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 50%;
		height: 2px;
		margin-top: -1px;
		background: rgba(170, 245, 240, 0.6);
		box-shadow: 0 0 8px 1px rgba(77, 232, 224, 0.45);
		transform: scaleX(0);
		animation: boot-line 8s forwards;
	}
	@keyframes boot {
		0%,
		10.6% {
			opacity: 0;
		}
		15.6% {
			opacity: 1;
		}
		45% {
			opacity: 0.85;
		}
		100% {
			opacity: 0;
		}
	}
	@keyframes boot-line {
		0%,
		5.4% {
			transform: scaleX(0);
			opacity: 0;
			animation-timing-function: ease-out;
		}
		5.6% {
			transform: scaleX(0.01);
			opacity: 1;
			animation-timing-function: ease-out;
		}
		11.25% {
			transform: scaleX(1);
			opacity: 1;
		}
		15.6%,
		100% {
			transform: scaleX(1);
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.boot {
			display: none;
		}
	}
	.btn {
		font: 500 13px/1 inherit;
		font-family: inherit;
		min-height: 40px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 6px;
		background: var(--panel);
		color: inherit;
		cursor: pointer;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		white-space: nowrap;
	}
	.btn.on {
		border-color: var(--amber);
		color: var(--amber-hi);
	}

	.btn:focus-visible {
		outline: 2px solid var(--amber-hi);
		outline-offset: 1px;
	}
	.check input {
		accent-color: var(--amber);
		margin: 0;
	}
	/* Above the planets' labels (drawn in the view at z-index up to 20). */
	.title,
	.dock,
	.views {
		z-index: 30;
	}
	/* --title-drop and --dock-lift make room for bars a page lays over the view. */
	.title {
		position: absolute;
		top: calc(max(12px, env(safe-area-inset-top, 0px)) + var(--title-drop, 0px));
		left: max(14px, env(safe-area-inset-left, 0px));
		pointer-events: none;
		text-shadow: 0 0 4px #000;
	}

	.views {
		position: absolute;
		top: calc(max(12px, env(safe-area-inset-top, 0px)) + var(--title-drop, 0px));
		right: max(12px, env(safe-area-inset-right, 0px));
		display: flex;
		border: 1px solid var(--line);
		border-radius: 6px;
		background: var(--panel);
		overflow: hidden;
	}
	.views button {
		min-height: 36px;
		padding: 0 12px;
		border: 0;
		background: none;
		color: var(--dim);
		font: 500 11px/1 inherit;
		font-family: inherit;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		cursor: pointer;
	}
	.views button.on {
		background: #e8b45a22;
		color: var(--amber-hi);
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
	.dock {
		position: absolute;
		left: max(12px, env(safe-area-inset-left, 0px));
		right: max(12px, env(safe-area-inset-right, 0px));
		bottom: calc(max(12px, env(safe-area-inset-bottom, 0px)) + var(--dock-lift, 0px));
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		pointer-events: none;
	}
	.dock > :global(*) {
		pointer-events: auto;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 6px;
	}
	.rates {
		display: flex;
		gap: 3px;
	}
	.rates .btn {
		padding: 0 10px;
	}
	.unfold {
		align-self: flex-end;
		opacity: 0.75;
	}
	/* The route: one list along the line of the system, dropping from the name at the top. */
	.route-sheet {
		position: absolute;
		z-index: 31;
		top: calc(max(12px, env(safe-area-inset-top, 0px)) + var(--title-drop, 0px) + 56px);
		left: max(10px, env(safe-area-inset-left, 0px));
		width: min(360px, calc(100% - 20px));
		max-height: calc(100% - 56px - var(--title-drop, 0px) - var(--dock-lift, 0px) - 90px);
		overflow-y: auto;
		padding: 8px 6px 10px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: #0a0c16eb;
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
	}
	.sheet-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 2px 8px 6px;
		color: var(--amber);
		font-size: 10.5px;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}
	.close,
	.moons-toggle {
		min-height: 36px;
		padding: 0 8px;
		border: 0;
		background: none;
		color: var(--dim);
		font: 12px/1 inherit;
		font-family: inherit;
		cursor: pointer;
	}
	.route,
	.moons {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.route {
		position: relative;
	}
	/* The rail: yellow at one end, red at the other, through the dusk between. */
	.route::before {
		content: '';
		position: absolute;
		left: 23px;
		top: 18px;
		bottom: 18px;
		width: 2px;
		background: linear-gradient(#ffd36b, #6b6258 50%, #ff5a3a);
		opacity: 0.7;
	}
	.row {
		display: flex;
		align-items: center;
	}
	.stop {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 38px;
		padding: 0 8px 0 0;
		border: 0;
		border-radius: 8px;
		background: none;
		color: var(--ink);
		font: 14px/1.2 inherit;
		font-family: inherit;
		text-align: left;
		cursor: pointer;
	}
	.stop:hover,
	.stop.on {
		background: #e8b45a1a;
		color: var(--amber-hi);
	}
	.whole {
		width: 100%;
		margin-bottom: 4px;
	}
	.dot {
		position: relative;
		flex: none;
		width: 48px;
		display: grid;
		place-items: center;
	}
	.dot i {
		display: block;
		border-radius: 50%;
		box-shadow: 0 0 0 2px #0a0c16;
	}
	.dot i.sun {
		box-shadow: 0 0 10px currentColor;
		color: inherit;
	}
	.dot i.system {
		width: 16px;
		height: 16px;
		border: 1.5px solid var(--amber);
		box-shadow: none;
	}
	.here {
		margin-left: auto;
		font-size: 10px;
		letter-spacing: 0.1em;
		color: #4de8e0;
	}
	.belt {
		padding: 2px 0 2px 58px;
		font-size: 10.5px;
		letter-spacing: 0.06em;
		color: var(--dim);
	}
	.moons {
		padding-left: 48px;
	}
	.moon {
		min-height: 34px;
		padding-left: 10px;
		font-size: 13px;
		color: #cfc9b8;
	}
	.namerow {
		display: flex;
		align-items: center;
		gap: 2px;
	}
	.up {
		pointer-events: auto;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 40px;
		margin: -4px 10px 0 0;
		padding: 0 14px 0 10px;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: var(--panel);
		color: var(--amber-hi);
		font: 500 13px/1 inherit;
		font-family: inherit;
		text-shadow: none;
		cursor: pointer;
	}
	.up span {
		font-size: 22px;
		line-height: 0.6;
		margin-top: -3px;
	}
	.up:hover {
		border-color: var(--amber);
	}
	.pick {
		pointer-events: auto;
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
		width: min(340px, 100%);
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
</style>
