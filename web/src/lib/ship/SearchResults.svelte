<script lang="ts">
	// What's found for the words typed on the console's search line, shown on the glass. Each
	// hit links to its own page; Enter on the line opens the first.
	import { goto } from '$app/navigation';
	import { createEntitySearch, type EntitySearchHit } from '$lib/entitySearch';

	let { query }: { query: string } = $props();

	const ROUTES: Record<string, string> = {
		character: '/database/characters',
		place: '/database/places',
		item: '/database/items',
		artifact: '/database/artifacts',
		association: '/database/associations',
		race: '/database/races',
		gamelog: '/chronicle'
	};
	const KIND: Record<string, string> = { gamelog: 'session' };
	const href = (hit: EntitySearchHit) => `${ROUTES[hit.type] ?? '/database'}/${hit.id}`;

	const run = createEntitySearch();
	let hits = $state<EntitySearchHit[]>([]);
	let busy = $state(false);
	/** The words the hits are for. */
	let shownFor = $state('');

	$effect(() => {
		const q = query.trim();
		if (!q) {
			hits = [];
			shownFor = '';
			busy = false;
			return;
		}
		busy = true;
		const t = setTimeout(async () => {
			const found = await run(q, { limit: 15 });
			if (found === null) return; // a newer search replaced this one
			hits = found;
			shownFor = q;
			busy = false;
		}, 200);
		return () => clearTimeout(t);
	});

	/** Opens the first hit, if there is one. */
	export function openFirst() {
		if (hits[0] && shownFor === query.trim()) goto(href(hits[0]));
	}
</script>

<div class="found">
	<div class="kicker">Search{#if busy}<span class="busy"> · looking</span>{/if}</div>
	{#if !query.trim()}
		<p class="hint">Type on the console below: people, places, items, artifacts, sessions.</p>
	{:else if !busy && shownFor && hits.length === 0}
		<p class="hint">Nothing on file for “{shownFor}”.</p>
	{:else}
		<ul>
			{#each hits as hit (hit.type + hit.id)}
				<li>
					<a href={href(hit)}>
						{#if hit.thumbnail}
							<img src={hit.thumbnail} alt="" loading="lazy" />
						{:else}
							<span class="mark" aria-hidden="true">{hit.name.charAt(0)}</span>
						{/if}
						<span class="text">
							<span class="name">{hit.name}</span>
							<span class="type">{KIND[hit.type] ?? hit.type}</span>
							{#if hit.description}<span class="desc">{hit.description}</span>{/if}
						</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.found {
		padding: 14px 12px 16px;
		color: #e8e4d8;
		font: 13px/1.4 var(--font-mono, ui-monospace, monospace);
	}
	.kicker {
		padding: 0 4px 8px;
		font-size: 10.5px;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: #e8b45a;
	}
	.busy {
		color: #9b97a8;
	}
	.hint {
		margin: 6px 4px;
		color: #9b97a8;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	a {
		display: flex;
		gap: 12px;
		align-items: flex-start;
		padding: 9px 6px;
		border-radius: 8px;
		color: inherit;
		text-decoration: none;
	}
	a:hover,
	a:focus-visible {
		background: rgba(255, 176, 0, 0.08);
		outline: none;
	}
	li:first-child a {
		background: rgba(255, 176, 0, 0.06);
	}
	img,
	.mark {
		flex: none;
		width: 38px;
		height: 38px;
		border-radius: 6px;
		object-fit: cover;
		border: 1px solid rgba(255, 176, 0, 0.25);
	}
	.mark {
		display: grid;
		place-items: center;
		background: #15130e;
		color: #e8b45a;
		font-size: 15px;
	}
	.text {
		min-width: 0;
		display: grid;
	}
	.name {
		font-size: 14px;
		color: #ffd58a;
	}
	.type {
		font-size: 10px;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: #9b97a8;
	}
	.desc {
		margin-top: 2px;
		color: #b8b2a2;
		font-size: 12px;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
</style>
