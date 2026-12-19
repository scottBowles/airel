<script lang="ts">
	// The console under the window: a strip of lit keys below the glass. The top row holds the
	// switches (time, labels, hide), which fold away while a screen is up so the glass gets their
	// room. The bottom row lights the station on the glass; there's no View key: tapping the lit
	// key again turns it off and leaves the window. Search is typed on the console itself: its key
	// turns the row into a search line just above your thumb, and the results show on the glass.
	//
	// It's one piece apart from what's on the glass, so another style of controls can replace it.
	import ShipIcon from './ShipIcon.svelte';
	import { RATES, STATIONS, type Station } from './stations';

	type Props = {
		/** The station on the glass, or null for the window. */
		station: Station | null;
		rate: number;
		labels: boolean;
		/** Hidden: the console slides away below the glass. */
		hidden?: boolean;
		/** What's typed on the search line. */
		query?: string;
		onstation: (s: Station) => void;
		onrate: (r: number) => void;
		onlabels: () => void;
		onhide: () => void;
		/** Enter on the search line. */
		onsubmit?: () => void;
	};
	let {
		station,
		rate,
		labels,
		hidden = false,
		query = $bindable(''),
		onstation,
		onrate,
		onlabels,
		onhide,
		onsubmit
	}: Props = $props();

	const searching = $derived(station === 'search');
	// A screen of its own is up: the switches fold away (System keeps them: it's the sky still).
	const folded = $derived(station !== null && station !== 'system');
	let line = $state<HTMLInputElement>();

	// A key turned off by a second tap wobbles as it goes out (Kozmo's eyes swing).
	let wob = $state<Station | null>(null);
	let wobTimer: ReturnType<typeof setTimeout> | undefined;

	function press(s: Station) {
		if (s === 'search' && !searching) {
			// Focus now, in the tap itself, so a phone raises its keyboard.
			line?.focus({ preventScroll: true });
		}
		if (s === station) {
			wob = s;
			clearTimeout(wobTimer);
			wobTimer = setTimeout(() => (wob = null), 1200);
		}
		onstation(s);
	}

	$effect(() => {
		if (!searching && document.activeElement === line) line?.blur();
	});
</script>

<div class="console" class:stowed={hidden} class:folded class:searching role="toolbar" aria-label="Ship's console">
	<div class="switches" inert={folded}>
		<span class="clock" title="Time"><ShipIcon name="time" size={17} /></span>
		{#each RATES as r (r)}
			<button
				type="button"
				class="rate"
				class:on={rate === r}
				aria-pressed={rate === r}
				aria-label={r ? `${r}× speed` : 'Pause'}
				onclick={() => onrate(r)}>{r ? `${r}×` : '‖'}</button
			>
		{/each}
		<button type="button" class="toggle first" class:on={labels} aria-pressed={labels} aria-label="Labels" onclick={onlabels}>
			<i class="led"></i><ShipIcon name="labels" size={18} />
		</button>
		<button type="button" class="toggle" aria-label="Hide everything" onclick={onhide}>
			<i class="led"></i><ShipIcon name="hide" size={17} />
		</button>
	</div>

	<div class="keys" inert={searching}>
		{#each STATIONS as s (s.id)}
			<button
				type="button"
				class="key {s.id}"
				class:on={station === s.id}
				class:wob={wob === s.id}
				aria-pressed={station === s.id}
				aria-label={s.label}
				onclick={() => press(s.id)}
			>
				<i class="led"></i><ShipIcon name={s.id} size={s.id === 'search' ? 20 : 22} />
			</button>
		{/each}
	</div>

	<div class="line" aria-hidden={!searching}>
		<button
			type="button"
			class="key search on"
			tabindex={searching ? 0 : -1}
			aria-pressed="true"
			aria-label="Put Search away"
			onclick={() => press('search')}
		>
			<i class="led"></i><ShipIcon name="search" size={20} />
		</button>
		<label class="slot">
			<input
				bind:this={line}
				bind:value={query}
				tabindex={searching ? 0 : -1}
				type="search"
				placeholder="Search the ship"
				autocomplete="off"
				enterkeyhint="search"
				aria-label="Search the ship"
				onkeydown={(e) => {
					if (e.key === 'Enter') {
						e.preventDefault();
						onsubmit?.();
					} else if (e.key === 'Escape') press('search');
				}}
			/>
		</label>
	</div>
</div>

<style>
	/* Heights are shared with the window (ShipWindow sets --console-h and --console-folded-h
	   from the same numbers), so what's on the glass stops just above the console. */
	.console {
		--row: 34px;
		--keys: 50px;
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 40;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 8px max(10px, env(safe-area-inset-right, 0px)) calc(10px + env(safe-area-inset-bottom, 0px))
			max(10px, env(safe-area-inset-left, 0px));
		background: linear-gradient(#1a1a21, #0b0b10 70%);
		border-top: 1px solid #45454f;
		box-shadow:
			0 -1px 0 #000,
			inset 0 1px 0 rgba(255, 255, 255, 0.06),
			0 -10px 24px rgba(0, 0, 0, 0.5);
		font-family: var(--font-mono, ui-monospace, monospace);
		transition: transform 0.35s cubic-bezier(0.3, 0.7, 0.2, 1);
	}
	.console::before {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		top: -3px;
		height: 2px;
		background: linear-gradient(90deg, transparent, rgba(255, 176, 0, 0.35), transparent);
	}
	/* Not `.hidden`: that's Tailwind's display: none. */
	.stowed {
		transform: translateY(105%);
	}
	.switches,
	.keys,
	.line {
		width: 100%;
		max-width: 560px;
		margin: 0 auto;
	}
	.switches {
		flex: none;
		display: flex;
		align-items: center;
		gap: 5px;
		height: var(--row);
		overflow: hidden;
		transition:
			height 0.4s cubic-bezier(0.3, 0.7, 0.2, 1),
			opacity 0.25s;
	}
	.folded .switches {
		height: 0;
		opacity: 0;
		pointer-events: none;
	}
	.clock {
		flex: none;
		display: grid;
		place-items: center;
		margin: 0 3px 0 2px;
		color: #e8b45a;
	}
	button {
		all: unset;
		box-sizing: border-box;
		cursor: pointer;
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		background: linear-gradient(#25252d, #16161c);
		border: 1px solid #30303a;
		border-radius: 7px;
		box-shadow:
			0 2px 0 #030304,
			inset 0 1px 0 rgba(255, 255, 255, 0.06);
		color: #a59d86;
		transition:
			color 0.15s,
			box-shadow 0.15s,
			transform 0.08s;
		-webkit-tap-highlight-color: transparent;
	}
	button:active {
		transform: translateY(1px);
		box-shadow:
			0 1px 0 #030304,
			inset 0 1px 0 rgba(255, 255, 255, 0.06);
	}
	button:focus-visible {
		outline: 2px solid #ffd58a;
		outline-offset: 1px;
	}
	.led {
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: #2a2620;
		flex: none;
		transition:
			background 0.15s,
			box-shadow 0.15s;
	}
	.on > .led {
		background: #ffb000;
		box-shadow: 0 0 6px #ffb000;
	}
	.rate {
		flex: none;
		width: 42px;
		height: var(--row);
		font-size: 12px;
	}
	.rate.on {
		color: #ffd58a;
		box-shadow:
			0 2px 0 #030304,
			inset 0 0 10px rgba(255, 176, 0, 0.22);
	}
	.toggle {
		flex: none;
		height: var(--row);
		padding: 0 9px;
		gap: 6px;
	}
	.toggle.first {
		margin-left: auto;
	}
	.toggle.on {
		color: #ffd58a;
	}
	.keys,
	.line {
		flex: none;
		height: var(--keys);
		display: flex;
		gap: 6px;
	}
	.key {
		flex: 1;
	}
	.key .led {
		position: absolute;
		top: 6px;
		right: 6px;
	}
	.key.search {
		flex: 0 0 58px;
	}
	.key.on {
		color: #ffd58a;
		background: linear-gradient(#2c2618, #18150e);
		box-shadow:
			0 2px 0 #030304,
			inset 0 0 14px rgba(255, 176, 0, 0.25),
			0 0 10px rgba(255, 176, 0, 0.12);
	}
	/* Searching: the keys give way to a search line. The line is always there, out of sight,
	   so the Search key can focus it within the tap (a phone only raises its keyboard then). */
	.line {
		position: absolute;
		left: 0;
		right: 0;
		bottom: calc(10px + env(safe-area-inset-bottom, 0px));
		padding: 0 max(10px, env(safe-area-inset-right, 0px)) 0 max(10px, env(safe-area-inset-left, 0px));
		opacity: 0;
		pointer-events: none;
	}
	.searching .keys {
		visibility: hidden;
	}
	.searching .line {
		opacity: 1;
		pointer-events: auto;
		animation: line-in 0.25s ease-out;
	}
	@keyframes line-in {
		from {
			opacity: 0;
			transform: translateY(7px);
		}
	}
	.slot {
		flex: 1;
		display: flex;
		align-items: center;
		min-width: 0;
		padding: 0 12px;
		border-radius: 7px;
		background: #07070a;
		border: 1px solid rgba(255, 176, 0, 0.55);
		box-shadow:
			inset 0 2px 4px rgba(0, 0, 0, 0.7),
			0 0 8px rgba(255, 176, 0, 0.15);
	}
	.slot input {
		all: unset;
		flex: 1;
		min-width: 0;
		font-size: 16px;
		color: #e8e4d8;
		user-select: text;
		-webkit-user-select: text;
	}
	.slot input::placeholder {
		color: #6f6858;
		font-size: 13px;
		letter-spacing: 0.04em;
	}
	.slot input::-webkit-search-cancel-button {
		display: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.console,
		.switches {
			transition-duration: 0.01ms;
		}
		.searching .line {
			animation: none;
		}
	}
</style>
