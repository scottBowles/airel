<script lang="ts">
	import { T, useTask } from '@threlte/core';
	import type { Snippet } from 'svelte';
	import type * as THREE from 'three';
	import { ellipsePath, kepler } from './orbits';

	type Props = {
		/** Seconds per turn. */
		period: number;
		/** Starting angle, radians. */
		phase?: number;
		/** Tilt of the orbital plane, degrees. */
		tilt?: number;
		position?: [number, number, number];
		/** How fast time runs: 1 is normal, 0 paused. */
		rate?: number;
		/**
		 * Mean distance (the semi-major axis). Given, the children are carried round on an
		 * ellipse with the centre at one focus; otherwise the caller places them on the +x axis.
		 */
		distance?: number;
		/** How oval: 0 is a circle. */
		ecc?: number;
		/** Direction of the nearest point, radians. */
		peri?: number;
		/** Keep the children pointing one way in space instead of turning with the orbit. */
		fixed?: boolean;
		/** Draws the path in this material. */
		ring?: THREE.Material;
		ringVisible?: boolean;
		children: Snippet;
	};
	let {
		period,
		phase = 0,
		tilt = 0,
		position = [0, 0, 0],
		rate = 1,
		distance,
		ecc = 0,
		peri = 0,
		fixed = false,
		ring,
		ringVisible = true,
		children
	}: Props = $props();

	// Anything placed on the +x axis inside circles the centre; because it turns with the
	// group, it keeps one face to the centre (tidal lock). On an ellipse the group turns by the
	// true anomaly, faster near the centre and slower far out, as Kepler has it.
	let spinner = $state<THREE.Group>();
	let carrier = $state<THREE.Group>();
	// svelte-ignore state_referenced_locally
	let mean = phase - peri;
	// svelte-ignore state_referenced_locally
	const path = ring && distance ? ellipsePath(distance, ecc, peri) : undefined;
	// Where it starts, so the first frame is already in place.
	// svelte-ignore state_referenced_locally
	const start = kepler(mean, ecc);
	useTask((delta) => {
		if (!spinner) return;
		mean += ((Math.PI * 2) / period) * delta * rate;
		if (distance === undefined) {
			spinner.rotation.y = mean + peri;
			return;
		}
		const { angle, r } = kepler(mean, ecc);
		spinner.rotation.y = peri + angle;
		if (carrier) {
			carrier.position.x = r * distance;
			if (fixed) carrier.rotation.y = -spinner.rotation.y;
		}
	});
	$effect(() => () => path?.dispose());
</script>

<T.Group {position} rotation.z={(tilt * Math.PI) / 180}>
	{#if path && ring}<T.LineLoop geometry={path} material={ring} visible={ringVisible} />{/if}
	<!-- svelte-ignore state_referenced_locally -->
	<T.Group bind:ref={spinner} rotation.y={distance === undefined ? phase : peri + start.angle}>
		{#if distance === undefined}
			{@render children()}
		{:else}
			<T.Group bind:ref={carrier} position.x={start.r * distance} rotation.y={fixed ? -(peri + start.angle) : 0}>{@render children()}</T.Group>
		{/if}
	</T.Group>
</T.Group>
