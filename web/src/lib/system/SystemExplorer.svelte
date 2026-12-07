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

	const GROUPS: { name: string; bodies: { id: string; name: string }[] }[] = [
		{
			name: 'Yellow Sun',
			bodies: [
				{ id: 'yellow', name: 'The Yellow Sun' },
				{ id: 'magmus', name: 'Magmus' },
				{ id: 'felucia', name: 'Felucia' },
				{ id: 'terran', name: 'Terran' },
				{ id: 'hyang-wan', name: 'Hyang Wan' },
				{ id: 'gonhirrim', name: 'Gonhirrim' }
			]
		},
		{ name: 'Moons of Gonhirrim', bodies: Object.entries(GONHIRRIM_MOONS).map(([id, m]) => ({ id, name: m.name })) },
		{
			name: 'Between the suns',
			bodies: [
				{ id: 'hielo', name: 'Hielo' },
				{ id: 'chromium', name: 'Chromium' }
			]
		},
		{
			name: 'Red Sun',
			bodies: [
				{ id: 'red', name: 'The Red Sun' },
				{ id: 'didymus', name: 'Didymus' },
				{ id: 'janus', name: 'Janus' },
				{ id: 'genussa', name: 'Genussa' },
				{ id: 'mystra', name: 'Mystra' }
			]
		}
	];
	const ALL = GROUPS.flatMap((g) => g.bodies.map((b) => ({ ...b, group: g.name })));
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
	const current = $derived(ALL.find((b) => b.id === focus));
	const shipAt = $derived(ALL.find((b) => b.id === ship));
	const outside = $derived(view === 'window');
	// Window to chart is a cut between two different things, a view out and a display, so the
	// chart powers up like a screen as it comes on (over the view's own fade out and in).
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
			{#if current}
				<button type="button" class="back" onclick={() => go(null)}>← System</button>
			{/if}
			<div class="kicker">{current ? current.group : 'The Airel system'}</div>
			<div class="name">{current ? current.name : 'Overview'}</div>
		{/if}
	</header>

	<div class="views" role="group" aria-label="View">
		<button type="button" class:on={!outside} onclick={() => (view = 'chart')} aria-pressed={!outside}>Chart</button>
		<button type="button" class:on={outside} onclick={() => ((view = 'window'), (menu = false), (selected = null))} aria-pressed={outside}>
			View
		</button>
	</div>

	<!-- Everything along the bottom stacks upward, whatever height the bar wraps to. -->
	<div class="dock">
	{#if menu}
		<div class="sheet" role="dialog" aria-label="Bodies">
			<div class="sheet-head">
				<span>Go to</span>
				<button type="button" class="btn" onclick={() => (menu = false)}>Close</button>
			</div>
			<button type="button" class="btn wide" class:on={focus === null} onclick={() => go(null)}>Overview of the system</button>
			{#each GROUPS as g (g.name)}
				<div class="group">{g.name}</div>
				<div class="grid">
					{#each g.bodies as b (b.id)}
						<button type="button" class="btn" class:on={focus === b.id} onclick={() => go(b.id)}>{b.name}</button>
					{/each}
				</div>
			{/each}
		</div>
	{/if}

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
			<!-- Go to looks at a place on the chart. Out of the window there's only what's outside:
			     going somewhere else would be the ship's own course, a later step. -->
			{#if !outside}
				<button type="button" class="btn primary" onclick={() => (menu = !menu)} aria-expanded={menu}>Go to…</button>
			{/if}
			{#if focus && !outside}
				<button type="button" class="btn" onclick={() => go(null)}>Overview</button>
			{/if}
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
	/* The chart powering up, on the clock SystemView uses (7 s in all): black for 0.12 s, the
	   line runs out across the screen by 0.45 s, opens to fill it by 0.95 s (the chart showing
	   between its edges), and the scanlines stay a while, then slowly fade. */
	.boot {
		position: absolute;
		inset: 0;
		z-index: 25;
		pointer-events: none;
		background: repeating-linear-gradient(to bottom, rgba(77, 232, 224, 0.08) 0 1px, transparent 1px 3px);
		opacity: 0;
		animation: boot 7s linear forwards;
	}
	.boot::before,
	.boot::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: 50%;
		height: 2px;
		margin-top: -1px;
		background: rgba(170, 245, 240, 0.6);
		box-shadow: 0 0 8px 1px rgba(77, 232, 224, 0.45);
	}
	/* The line: a point that runs out sideways. */
	.boot::before {
		transform: scaleX(0);
		animation: boot-line 7s forwards;
	}
	/* Its two edges, parting to the top and bottom as the picture opens between them. */
	.boot::after {
		top: 50%;
		bottom: 50%;
		height: auto;
		margin: 0;
		background: none;
		box-shadow: none;
		border-top: 2px solid rgba(170, 245, 240, 0.6);
		border-bottom: 2px solid rgba(170, 245, 240, 0.6);
		opacity: 0;
		animation: boot-edges 7s forwards;
	}
	@keyframes boot {
		0%,
		1.6% {
			opacity: 0;
		}
		6.4% {
			opacity: 1;
		}
		40% {
			opacity: 0.85;
		}
		100% {
			opacity: 0;
		}
	}
	@keyframes boot-line {
		0%,
		1.7% {
			transform: scaleX(0);
			opacity: 0;
			animation-timing-function: ease-out;
		}
		2% {
			transform: scaleX(0.01);
			opacity: 1;
		}
		6.4% {
			transform: scaleX(1);
			opacity: 1;
		}
		8% {
			opacity: 0;
		}
		100% {
			transform: scaleX(1);
			opacity: 0;
		}
	}
	@keyframes boot-edges {
		0%,
		6.4% {
			top: 50%;
			bottom: 50%;
			opacity: 0;
		}
		6.5% {
			top: 50%;
			bottom: 50%;
			opacity: 0.9;
			animation-timing-function: ease-out;
		}
		13.6% {
			top: 0%;
			bottom: 0%;
			opacity: 0.45;
		}
		17%,
		100% {
			top: 0%;
			bottom: 0%;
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
	.btn.primary {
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
	.back {
		pointer-events: auto;
		margin: -10px 0 4px -10px;
		padding: 10px;
		border: 0;
		background: none;
		color: var(--amber-hi);
		font: 500 13px/1 inherit;
		font-family: inherit;
		cursor: pointer;
		text-shadow: inherit;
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
	.sheet {
		width: min(520px, 100%);
		max-height: 60vh;
		overflow-y: auto;
		padding: 12px;
		border: 1px solid var(--line);
		border-radius: 8px;
		background: #0a0c16f2;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.sheet-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		color: var(--amber);
		font-size: 11px;
		letter-spacing: 0.1em;
		text-transform: uppercase;
	}
	.group {
		margin-top: 6px;
		color: var(--dim);
		font-size: 10.5px;
		letter-spacing: 0.1em;
		text-transform: uppercase;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
		gap: 5px;
	}
	.grid .btn,
	.wide {
		justify-content: flex-start;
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
