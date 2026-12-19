<script lang="ts">
	// Every body in one list along the line of the system, to go to: dropped from the name of
	// the one in view. Where it sits is set by the page (--sheet-top, --sheet-left, --sheet-max-h).
	import { MOON_STOPS, ROUTE } from './route';

	type Props = {
		/** The body in view, or null for the whole system. */
		focus: string | null;
		/** The body the ship is in orbit round. */
		ship: string;
		ongo: (id: string | null) => void;
		onclose: () => void;
	};
	let { focus, ship, ongo, onclose }: Props = $props();

	/** Gonhirrim's moons, folded out on the route: open while it or a moon is in focus. */
	let moonsOpen = $state(false);
	$effect(() => {
		if (focus === 'gonhirrim' || MOON_STOPS.some((m) => m.id === focus)) moonsOpen = true;
	});
</script>

<div class="route-sheet" role="dialog" aria-label="Go to">
	<div class="sheet-head">
		<span>Go to</span>
		<button type="button" class="close" onclick={onclose}>Close</button>
	</div>
	<button type="button" class="stop whole" class:on={focus === null} onclick={() => ongo(null)}>
		<span class="dot"><i class="system"></i></span>The whole system
	</button>
	<ol class="route">
		{#each ROUTE as b (b.id)}
			<li>
				{#if b.belt}<div class="belt">· · the belt · ·</div>{/if}
				<div class="row">
					<button type="button" class="stop" class:on={focus === b.id} onclick={() => ongo(b.id)}>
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
							<li><button type="button" class="stop moon" class:on={focus === m.id} onclick={() => ongo(m.id)}>{m.name}</button></li>
						{/each}
					</ol>
				{/if}
			</li>
		{/each}
	</ol>
</div>

<style>
	.route-sheet {
		--ink: #e8e4d8;
		--dim: #9b97a8;
		--amber: #e8b45a;
		--amber-hi: #ffd58a;
		--line: #3a3d52;
		position: absolute;
		z-index: 31;
		top: var(--sheet-top, 68px);
		left: var(--sheet-left, 10px);
		width: min(360px, calc(100% - 20px));
		max-height: var(--sheet-max-h, calc(100% - 160px));
		overflow-y: auto;
		padding: 8px 6px 10px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: #0a0c16eb;
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		color: var(--ink);
		font: 13px/1.4 var(--font-mono, ui-monospace, monospace);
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
</style>
