<script lang="ts">
	import { SHIP_ICONS, type ShipIconName } from './icons';

	let { name, size = 16 }: { name: ShipIconName; size?: number } = $props();
</script>

<!-- The markup is our own constant set (icons.ts), never data. -->
<svg class="ship-icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html SHIP_ICONS[name]}
</svg>

<style>
	.ship-icon {
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.7;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	/* Kozmo's googly pupils swing loose and settle when it comes on (a parent with .on or .wob). */
	@keyframes goggleA {
		0% { transform: rotate(0); }
		14% { transform: rotate(100deg); }
		34% { transform: rotate(-62deg); }
		54% { transform: rotate(34deg); }
		74% { transform: rotate(-14deg); }
		100% { transform: rotate(0); }
	}
	@keyframes goggleB {
		0% { transform: rotate(0); }
		14% { transform: rotate(-115deg); }
		34% { transform: rotate(55deg); }
		54% { transform: rotate(-26deg); }
		74% { transform: rotate(10deg); }
		100% { transform: rotate(0); }
	}
	:global(.on) > .ship-icon :global(.pu.pa),
	:global(.wob) > .ship-icon :global(.pu.pa) {
		animation: goggleA 0.95s cubic-bezier(0.3, 0.6, 0.4, 1);
	}
	:global(.on) > .ship-icon :global(.pu.pb),
	:global(.wob) > .ship-icon :global(.pu.pb) {
		animation: goggleB 1s cubic-bezier(0.3, 0.6, 0.4, 1) 0.04s;
	}
	@media (prefers-reduced-motion: reduce) {
		.ship-icon :global(.pu) {
			animation: none !important;
		}
	}
</style>
