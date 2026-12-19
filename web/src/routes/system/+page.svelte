<script lang="ts">
	// The ship's window, onto the Airel system, with the console beneath it. The console's keys
	// put the app's own pages on the glass without leaving the window: each is a shallow route
	// (its address in the bar, and Back takes it off), drawn by the real page with its data
	// loaded here. Reloading one, or opening its address, gives the page on its own.
	import type { ComponentProps } from 'svelte';
	import { goto, preloadData, pushState, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import ShipWindow from '$lib/ship/ShipWindow.svelte';
	import { isPageStation, PAGE_HREF, type PageStation, type Station } from '$lib/ship/stations';
	import ChroniclePage from '../chronicle/+page.svelte';
	import DatabasePage from '../database/+page.svelte';
	import KozmoPage from '../kozmo/+page.svelte';

	const station = $derived(page.state.station ?? null);

	type Loaded = {
		chronicle?: ComponentProps<typeof ChroniclePage>['data'];
		kozmo?: ComponentProps<typeof KozmoPage>['data'];
	};
	let loaded = $state.raw<Loaded>({});

	// The console stands in for the app's tab bar here (see `body.ship-window` in app.css).
	$effect(() => {
		document.body.classList.add('ship-window');
		return () => document.body.classList.remove('ship-window');
	});

	function go(next: Station | null) {
		if (next === station) return;
		if (next === null) {
			// Every screen is opened from the window, so the window is one step back.
			history.back();
			return;
		}
		const url = isPageStation(next) ? PAGE_HREF[next] : '/system';
		if (station === null) pushState(url, { station: next });
		else replaceState(url, { station: next });
		if (isPageStation(next)) void load(next);
	}

	async function load(s: PageStation) {
		if (s === 'database' || loaded[s]) return;
		const r = await preloadData(PAGE_HREF[s]);
		if (r.type === 'redirect') {
			goto(r.location);
		} else if (r.status !== 200) {
			// Let the page itself say what went wrong.
			goto(PAGE_HREF[s]);
		} else {
			loaded = { ...loaded, [s]: r.data };
		}
	}

	// Back to a screen (Back after leaving the window, say) loads its page if it isn't yet.
	$effect(() => {
		if (isPageStation(station)) void load(station);
	});
</script>

<svelte:head><title>The Airel system</title></svelte:head>

<ShipWindow {station} onstation={go}>
	{#snippet screen(k)}
		{#if k === 'database'}
			<DatabasePage />
		{:else if k === 'chronicle' && loaded.chronicle}
			<ChroniclePage data={loaded.chronicle} />
		{:else if k === 'kozmo' && loaded.kozmo}
			<KozmoPage data={loaded.kozmo} />
		{:else}
			<p class="loading">Loading {k}…</p>
		{/if}
	{/snippet}
</ShipWindow>

<style>
	.loading {
		margin: 0;
		padding: 16px;
		color: #9b97a8;
		font: 12px/1.4 var(--font-mono, ui-monospace, monospace);
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}
</style>
