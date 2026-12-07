<script lang="ts">
	// The whole system: both suns, the planets on their orbits, the belt with Hielo, Chromium on
	// its figure-eight. Each body has a label to click; clicking flies the camera to it and follows
	// it round its orbit. Layout and speeds are in layout.ts.
	//
	// Two ways to look: the chart (the system from outside, the ship a marker on it) and the window
	// (out of the ship, parked in orbit round a body: its surface below, the sky beyond).
	import { T, useStage, useTask, useThrelte } from '@threlte/core';
	import { HTML, OrbitControls } from '@threlte/extras';
	import { onDestroy, onMount } from 'svelte';
	import * as THREE from 'three';
	import type { OrbitControls as Controls } from 'three/examples/jsm/controls/OrbitControls.js';
	import { mapUrl, type MapSize } from './assets';
	import AsteroidBelt from './AsteroidBelt.svelte';
	import { CHROMIUM, DIDYMUS, DIDYMUS_PRIME, GONHIRRIM_MOONS, HIELO, HYANG_WAN_MOON, type BodyLook } from './bodies';
	import type { Pin } from './geo';
	import { layoutLabels, type LabelInput, type Placement } from './labels';
	import {
		BELT,
		CHROMIUM_PERIOD,
		figureEight,
		HIELO_AT,
		PLANETS,
		period,
		D,
		RED_AT,
		SIZE,
		SUN_RADIUS,
		YELLOW_AT,
		type Vec3
	} from './layout';
	import Orbit from './Orbit.svelte';
	import Planet from './Planet.svelte';
	import StarField from './StarField.svelte';
	import Sun from './Sun.svelte';
	import { RED_SUN, YELLOW_SUN } from './sunShader';

	type Props = {
		/** How fast time runs: 1 normal, 0 paused. */
		rate?: number;
		/** The body the camera follows (its slug), or null for the overview. */
		focus?: string | null;
		/** Names on bodies and places. Off for a clean view: bodies can still be tapped. */
		labels?: boolean;
		/** 'chart': the system from outside. 'window': out of the ship's window. */
		view?: 'chart' | 'window';
		/** The body the ship is in orbit round (its slug). */
		ship?: string;
		onpin?: (pin: Pin) => void;
		/** Map size for the body in focus: full, or mid on a phone (full maps can crash it). */
		focusMaps?: MapSize;
		/** For phones: fewer belt rocks, dust and stars. */
		lite?: boolean;
	};
	let {
		rate = 1,
		focus = $bindable(null),
		labels = true,
		view = 'chart',
		ship = 'magmus',
		onpin,
		focusMaps = 'full',
		lite = false
	}: Props = $props();
	/**
	 * How fast the system's clock runs at 1×. The periods in the layout (Magmus's year a minute)
	 * suit watching orbits sped up; at 1× everything turns at a fifteenth of that, so out of the
	 * window the world below and the sun above move calmly. Faster is a button away.
	 */
	const TIME_SCALE = 1 / 15;
	const clock = $derived(rate * TIME_SCALE);
	// Which view is on screen. It lags `view` by half a fade: a switch dims the screen, cuts, and
	// brightens again, as a display changing feeds would (a glide between the two read badly).
	// svelte-ignore state_referenced_locally
	let windowView = $state(view === 'window');

	const MOONS = Object.entries(GONHIRRIM_MOONS);
	const SUN_REACH = 0.7 * D;
	const sunAt = (s: 'yellow' | 'red') => (s === 'yellow' ? YELLOW_AT : RED_AT);

	/** Planet props from a body's look, at the system view's size. */
	const looks = (l: BodyLook, scale = SIZE) => ({
		radius: l.radius * scale,
		glow: l.glow ?? 1,
		flicker: l.flicker ?? 0,
		metalness: l.metalness ?? 0,
		clouds: l.clouds,
		atmosphere: l.atmosphere,
		twilight: l.twilight
	});

	/** How big each focusable body is, for how close the camera comes. */
	const RADIUS: Record<string, number> = {
		yellow: SUN_RADIUS,
		red: SUN_RADIUS,
		chromium: CHROMIUM.radius * SIZE,
		hielo: HIELO.radius * SIZE,
		didymus: 2.2 * SIZE,
		gonhirrim: 4,
		'hyang-wan-moon': HYANG_WAN_MOON.radius * SIZE,
		...Object.fromEntries(PLANETS.map((p) => [p.slug, p.look.radius * (p.slug === 'gonhirrim' ? 1 : SIZE)])),
		...Object.fromEntries(MOONS.map(([slug, m]) => [slug, m.radius]))
	};
	/** Moons get labels only while their planet (or one of them) is in focus. */
	const inGonhirrim = $derived(focus === 'gonhirrim' || MOONS.some(([s]) => s === focus));

	// Each focusable body's group, to follow it.
	const refs: Record<string, THREE.Group | undefined> = $state({});
	// Each planet's tilted axis (the group its globe turns in), for the ship's orbit round it.
	const axes: Record<string, THREE.Group | undefined> = {};
	const DEG = Math.PI / 180;
	/** Turns per second of the layout's clock. */
	const spinOf = (p: (typeof PLANETS)[number]) => (p.tidal ? 0 : p.day ? 1 / p.day : 0.003);

	// Places on the body in focus (Didymus: Prime's).
	let pins = $state<Pin[]>([]);
	$effect(() => {
		pins = [];
		const slug = focus === 'didymus' ? 'didymus-prime' : focus;
		if (!slug || slug === 'yellow' || slug === 'red') return;
		fetch(mapUrl(slug, 'pins.json'))
			.then((r) => (r.ok ? r.json() : { pins: [] }))
			.then((d) => {
				const now = focus === 'didymus' ? 'didymus-prime' : focus;
				if (slug === now) pins = d.pins;
			});
	});
	const pinsFor = (slug: string) =>
		labels && !windowView && (focus === slug || (focus === 'didymus' && slug === 'didymus-prime')) ? pins : [];
	/**
	 * Small maps for every body but the one in focus and the one the ship is round. The ship's
	 * keeps its large maps on the chart too: switching them rebuilt the planet, which reloaded
	 * them on the way back to the window and showed it blinking in.
	 */
	const size = (slug: string): MapSize => {
		const near = (n: string | null) => n === slug || (n === 'didymus' && slug === 'didymus-prime');
		return near(focus) || near(ship) ? focusMaps : 'far';
	};

	// Chromium runs its figure-eight; its "sun" (for the night side) blends both (see the task).
	let chromium = $state<THREE.Group>();
	let chromiumSun = $state<Vec3>(YELLOW_AT);
	const chromiumDir = new THREE.Vector3();
	const chromiumDirShown = new THREE.Vector3(1, 0, 0);
	let s = 0.4;
	const chromiumPath = (() => {
		const pts: THREE.Vector3[] = [];
		for (let i = 0; i <= 400; i++) pts.push(new THREE.Vector3(...figureEight((i / 400) * Math.PI * 2)));
		return new THREE.BufferGeometry().setFromPoints(pts);
	})();
	const circle = (r: number) => {
		const pts: THREE.Vector3[] = [];
		for (let i = 0; i < 256; i++) pts.push(new THREE.Vector3(r * Math.cos((i / 256) * Math.PI * 2), 0, r * Math.sin((i / 256) * Math.PI * 2)));
		return new THREE.BufferGeometry().setFromPoints(pts);
	};
	const rings = PLANETS.map((p) => circle(p.distance * D));
	const line = (color: number, opacity: number) =>
		new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
	const yellowLine = line(0xe8c070, 0.2);
	const redLine = line(0xe07060, 0.2);
	const chromiumLine = line(0x9a90d0, 0.16);

	// --- Camera: an overview, or flying to and following a body ---------------------------
	const HOME = new THREE.Vector3(0, 230, 300);
	const { size: viewport, mainStage, renderStage } = useThrelte();
	// The camera follows a body after everything has moved this frame (orbits, controls), just
	// before drawing; otherwise it chases where the body was a frame ago, and at high speed the
	// body swings off centre.
	const followStage = useStage('system-follow', { after: mainStage, before: renderStage });
	/** The overview's camera: further back on a tall, narrow screen, so both suns fit across it. */
	function homeCam(out: THREE.Vector3) {
		const { width, height } = viewport.current;
		const aspect = width && height ? width / height : 1.6;
		return out.copy(HOME).multiplyScalar(Math.max(1, 1.5 / aspect));
	}
	const HOME_CAM = homeCam(new THREE.Vector3());
	const HOME_TARGET = new THREE.Vector3(0, 0, 0);
	let controls = $state<Controls>();
	let camera = $state<THREE.PerspectiveCamera>();
	let blend = 1;
	const startCam = new THREE.Vector3();
	const startTarget = new THREE.Vector3();
	const goal = new THREE.Vector3();
	const last = new THREE.Vector3();
	const goalCam = new THREE.Vector3();
	$effect(() => {
		void focus;
		if (!camera || !controls) return;
		startCam.copy(camera.position);
		startTarget.copy(controls.target);
		blend = 0;
	});
	// Riding along with a body as it orbits: the camera keeps its place relative to the body and
	// its sun, so a view of the day side stays on the day side while the planet turns beneath it.
	const SUN_OF: Record<string, Vec3> = {
		...Object.fromEntries(PLANETS.map((p) => [p.slug, sunAt(p.sun)])),
		...Object.fromEntries(MOONS.map(([slug]) => [slug, YELLOW_AT])),
		hielo: YELLOW_AT
	};
	const toYellow = new THREE.Vector3();
	const toRed = new THREE.Vector3();
	/** The level direction from a body toward its light; false for a sun. */
	function sunward(slug: string, at: THREE.Vector3, out: THREE.Vector3) {
		if (slug === 'chromium') {
			// Between two suns: each direction weighted by that sun's light (1/d²), so the view
			// eases round as Chromium crosses from one lobe of its figure-eight to the other.
			toYellow.set(...YELLOW_AT).sub(at);
			toRed.set(...RED_AT).sub(at);
			out.copy(toYellow).divideScalar(toYellow.length() ** 3).addScaledVector(toRed, 1 / toRed.length() ** 3);
		} else if (SUN_OF[slug]) out.set(...SUN_OF[slug]).sub(at);
		else return false;
		out.y = 0;
		if (out.lengthSq() < 1e-12) return false;
		out.normalize();
		return true;
	}
	const UP = new THREE.Vector3(0, 1, 0);
	const sunNow = new THREE.Vector3();
	const sunLast = new THREE.Vector3();
	let haveSun = false;
	const offset = new THREE.Vector3();

	// --- The ship, in orbit round a body ----------------------------------------------------
	// A high orbit, tilted a little: out of the window most of the body's disc shows below, its
	// limb curving across the view, and day and night pass slowly beneath as the ship goes round.
	// Lower, the surface filled the view as a smooth, close-up blur; higher, it shows as a world.
	/** Orbit radius in body radii. */
	const SHIP_ORBIT = 2.2;
	/** Seconds per orbit on the layout's clock (15 minutes at 1×). */
	const SHIP_PERIOD = 60;
	const SHIP_TILT = 0.35;
	/** How far below the direction of travel the window looks, so the limb sits low in the view. */
	const PITCH = 1.1;
	const WINDOW_FOV = 60;
	const CHART_FOV = 45;
	let shipAngle = 0;
	let shipMarker = $state<THREE.Group>();
	const shipAt = new THREE.Vector3();
	const shipBody = new THREE.Vector3();
	const down = new THREE.Vector3();
	const ahead = new THREE.Vector3();
	const side = new THREE.Vector3();
	const lookGoal = new THREE.Vector3();
	// The ship's orbit is set by the body's own axis, a little inclined to its equator, so it
	// keeps the same relation to the world below whichever way that axis leans.
	const orbitNormal = new THREE.Vector3();
	const orbitBasisX = new THREE.Vector3();
	const orbitBasisY = new THREE.Vector3();
	const axisQuat = new THREE.Quaternion();
	const Z = new THREE.Vector3(0, 0, 1);
	/** The ship's place this frame: round its body, in the tilted orbit's plane. */
	function placeShip(delta: number) {
		shipAngle += ((Math.PI * 2) / SHIP_PERIOD) * delta * clock;
		const body = refs[ship];
		if (!body) return false;
		body.getWorldPosition(shipBody);
		orbitNormal.set(0, 1, 0);
		const axis = axes[ship];
		if (axis) orbitNormal.applyQuaternion(axis.getWorldQuaternion(axisQuat));
		orbitBasisX.crossVectors(orbitNormal, Z).normalize();
		orbitNormal.applyAxisAngle(orbitBasisX, SHIP_TILT);
		orbitBasisY.crossVectors(orbitNormal, orbitBasisX).normalize();
		const r = RADIUS[ship] * SHIP_ORBIT;
		shipAt
			.copy(shipBody)
			.addScaledVector(orbitBasisX, r * Math.cos(shipAngle))
			.addScaledVector(orbitBasisY, r * Math.sin(shipAngle));
		shipMarker?.position.copy(shipAt);
		return true;
	}
	// Looking round out of the window: drag to turn the view (yaw, pitch), within limits.
	let lookYaw = 0;
	let lookPitch = 0;
	const { renderer, dom } = useThrelte();
	onMount(() => {
		const el = renderer.domElement;
		let from: { x: number; y: number } | null = null;
		const start = (e: PointerEvent) => {
			if (windowView) from = { x: e.clientX, y: e.clientY };
		};
		const move = (e: PointerEvent) => {
			if (!from || !windowView) return;
			const k = (Math.PI / el.clientHeight) * 0.8;
			lookYaw = THREE.MathUtils.clamp(lookYaw + (e.clientX - from.x) * k, -1.6, 1.6);
			lookPitch = THREE.MathUtils.clamp(lookPitch + (e.clientY - from.y) * k, -0.9, 0.6);
			from = { x: e.clientX, y: e.clientY };
		};
		const end = () => (from = null);
		el.addEventListener('pointerdown', start);
		window.addEventListener('pointermove', move);
		window.addEventListener('pointerup', end);
		return () => {
			el.removeEventListener('pointerdown', start);
			window.removeEventListener('pointermove', move);
			window.removeEventListener('pointerup', end);
		};
	});
	// Moving between chart and window. The chart is a display on the window's glass; the
	// window is the real thing. Out to the chart, the glass frosts and dims over the view, and
	// the chart comes up on it, bright and soft settling to sharp (a line runs across first and
	// scanlines linger, drawn by SystemExplorer on the same clock). Back to the window, the
	// chart fades off the glass and the glass clears, from frosted and dim to the view itself.
	// Both need the picture before the switch alongside the one after: the last frame is
	// copied, just after it's drawn, to a still laid behind (to the chart) or over (to the
	// window) the live view.
	const windowQuat = new THREE.Quaternion();
	const m4 = new THREE.Matrix4();
	const ORIGIN = new THREE.Vector3();
	const FROST = 'blur(16px) brightness(0.3)';
	let timer: ReturnType<typeof setTimeout> | undefined;
	let anims: Animation[] = [];
	let still: HTMLCanvasElement | undefined;
	const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	function show(on: boolean) {
		// The whole view, labels too, not just the canvas.
		dom.style.transition = 'none';
		dom.style.opacity = on ? '1' : '0';
	}
	function clearStill() {
		anims.forEach((a) => a.cancel());
		anims = [];
		still?.remove();
		still = undefined;
		clearTimeout(timer);
	}
	onMount(() => {
		// The first frame fades in, too, rather than appearing mid-load.
		show(false);
		requestAnimationFrame(() => {
			dom.style.transition = 'opacity 0.6s ease';
			dom.style.opacity = '1';
		});
		return clearStill;
	});
	// A copy of the frame just drawn, taken in the same frame (the canvas is cleared after).
	let wantStill: ((c: HTMLCanvasElement) => void) | null = null;
	const afterRender = useStage('system-after-render', { after: renderStage });
	useTask(
		() => {
			if (!wantStill) return;
			const src = renderer.domElement;
			const c = document.createElement('canvas');
			c.width = src.width;
			c.height = src.height;
			c.getContext('2d')?.drawImage(src, 0, 0);
			Object.assign(c.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' });
			const done = wantStill;
			wantStill = null;
			done(c);
		},
		{ stage: afterRender, autoInvalidate: false }
	);
	function switchTo(toWindow: boolean) {
		lookYaw = 0;
		lookPitch = 0;
		windowView = toWindow;
		if (!toWindow && camera && controls) {
			// The chart comes up on the whole system, with the ship a marker on it, wherever the
			// camera was out of the window.
			focus = null;
			camera.position.copy(homeCam(startCam));
			controls.target.copy(HOME_TARGET);
			camera.lookAt(HOME_TARGET);
			camera.fov = CHART_FOV;
			camera.updateProjectionMatrix();
			haveSun = false;
			blend = 1;
		}
	}
	$effect(() => {
		const toWindow = view === 'window';
		if (!camera || !controls || toWindow === windowView) return;
		clearStill();
		if (reduced) {
			switchTo(toWindow);
			return;
		}
		wantStill = (c) => {
			still = c;
			const parent = dom.parentElement!;
			if (toWindow) {
				// The chart, over the window: it fades off the glass as the glass clears.
				c.style.zIndex = '22';
				parent.insertBefore(c, dom.nextSibling);
				switchTo(true);
				anims = [
					c.animate([{ opacity: 1, filter: 'brightness(1)' }, { opacity: 0, filter: 'brightness(1.3)' }], {
						duration: 800,
						easing: 'ease-in',
						fill: 'forwards'
					}),
					// Clear by the time the chart is gone: no fading in after it.
					dom.animate([{ filter: FROST }, { filter: FROST, offset: 0.12 }, { filter: 'blur(0px) brightness(1)' }], {
						duration: 800,
						easing: 'ease-in-out'
					})
				];
				timer = setTimeout(clearStill, 850);
			} else {
				// The window, behind the chart: it frosts and dims, and the chart comes up on it.
				parent.insertBefore(c, dom);
				show(false);
				switchTo(false);
				show(true);
				anims = [
					// The window frosts and dims, and stays there behind the chart a good while
					// before it's gone: the chart comes up translucent over it, like a picture on
					// glass, and only then becomes solid.
					c.animate(
						[
							{ filter: 'blur(0px) brightness(1)', opacity: 1 },
							{ filter: 'blur(12px) brightness(0.5)', opacity: 1, offset: 0.4 },
							{ filter: FROST, opacity: 1, offset: 0.75 },
							{ filter: FROST, opacity: 0 }
						],
						{ duration: 1500, easing: 'ease-in-out', fill: 'forwards' }
					),
					dom.animate(
						[
							{ opacity: 0, filter: 'brightness(1.6) blur(3px)' },
							{ opacity: 0.6, filter: 'brightness(1.3) blur(1px)', offset: 0.35 },
							{ opacity: 0.75, filter: 'brightness(1.1) blur(0px)', offset: 0.7 },
							{ opacity: 1, filter: 'brightness(1) blur(0px)' }
						],
						// Once the chart is in, the window behind goes quickly.
						{ duration: 1200, delay: 300, easing: 'ease-out', fill: 'backwards' }
					)
				];
				timer = setTimeout(clearStill, 1600);
			}
		};
	});
	/** Out of the window: the camera at the ship, looking along its path and down at the limb. */
	function windowPose(out: THREE.Quaternion) {
		down.copy(shipBody).sub(shipAt).normalize();
		ahead.crossVectors(orbitNormal, down).normalize(); // direction of travel
		side.crossVectors(ahead, down).normalize();
		lookGoal.copy(ahead).applyAxisAngle(side, PITCH + lookPitch).applyAxisAngle(down, -lookYaw).normalize();
		m4.lookAt(ORIGIN, lookGoal, side.copy(down).negate());
		return out.setFromRotationMatrix(m4);
	}

	useTask((delta) => {
		// A planet with its own day doesn't turn with its orbit: undo its orbit's turn, so it
		// keeps its axis pointing one way in space and turns only by its day.
		for (const p of PLANETS) {
			const g = refs[p.slug];
			if (p.day && g?.parent) g.rotation.y = -g.parent.rotation.y;
		}
		s += ((Math.PI * 2) / CHROMIUM_PERIOD) * delta * clock;
		if (chromium) {
			chromium.position.set(...figureEight(s));
			// Its night side faces away from both suns' light together, as the camera reckons it,
			// so the ember glow moves smoothly round instead of jumping sides mid-figure-eight.
			if (sunward('chromium', chromium.position, chromiumDir) && chromiumDir.angleTo(chromiumDirShown) > 0.01) {
				chromiumDirShown.copy(chromiumDir);
				const at = chromium.position.clone().addScaledVector(chromiumDir, 200);
				chromiumSun = [at.x, at.y, at.z];
			}
		}
		if (!camera || !controls) return;
		const placed = placeShip(delta);
		if (windowView) {
			if (!placed) return;
			camera.position.copy(shipAt);
			camera.quaternion.copy(windowPose(windowQuat));
			if (camera.fov !== WINDOW_FOV) {
				camera.fov = WINDOW_FOV;
				camera.updateProjectionMatrix();
			}
			// Keep the controls' target just ahead, so they don't yank the camera when the chart
			// returns.
			controls.target.copy(camera.position).add(new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion));
			if (hidden.length) hidden = [];
			return;
		}
		const body = focus ? refs[focus] : null;
		if (body) body.getWorldPosition(goal);
		else goal.copy(HOME_TARGET);
		if (blend < 1) {
			blend = Math.min(1, blend + delta / 1.8);
			const e = blend * blend * (3 - 2 * blend);
			if (body) {
				// Fly straight in from where we are, to a few radii out.
				goalCam.copy(startCam).sub(goal).normalize().multiplyScalar(RADIUS[focus!] * 5).add(goal);
			} else homeCam(goalCam);
			camera.position.lerpVectors(startCam, goalCam, e);
			controls.target.lerpVectors(startTarget, goal, e);
		} else if (body && camera.position.distanceTo(goal) > Math.max(RADIUS[focus!] * 30, 25)) {
			// Zoomed well out: back to the overview, as if Overview were pressed.
			focus = null;
		} else if (body) {
			// Ride along: move with the body, and turn with it about its sun, keeping whatever
			// angle the user has turned to relative to the sun.
			offset.copy(camera.position).sub(last);
			if (haveSun && sunward(focus!, goal, sunNow)) {
				const turn = Math.atan2(sunLast.x * sunNow.z - sunLast.z * sunNow.x, sunLast.x * sunNow.x + sunLast.z * sunNow.z);
				offset.applyAxisAngle(UP, -turn);
			}
			camera.position.copy(goal).add(offset);
			controls.target.copy(goal);
			// The controls aimed the camera earlier this frame, before it turned: aim it again.
			camera.lookAt(goal);
		}
		last.copy(goal);
		haveSun = !!body && sunward(focus!, goal, sunLast);
		hideLabels();
		layoutTags();
	}, { stage: followStage });

	// Labels hidden: the followed body's own (it's in plain view) and any behind it.
	let hidden = $state<string[]>([]);
	const labelAt = new THREE.Vector3();
	const toLabel = new THREE.Vector3();
	const toGoal = new THREE.Vector3();
	function hideLabels() {
		if (!camera) return;
		const next: string[] = [];
		if (focus && refs[focus]) {
			next.push(focus);
			toGoal.copy(goal).sub(camera.position);
			const dist = toGoal.length();
			toGoal.divideScalar(dist);
			for (const [slug, obj] of Object.entries(refs)) {
				if (!obj || slug === focus) continue;
				obj.getWorldPosition(labelAt);
				toLabel.copy(labelAt).sub(camera.position);
				const along = toLabel.dot(toGoal);
				if (along < dist) continue;
				// Behind the body: inside its disc as seen from the camera.
				const off = toLabel.addScaledVector(toGoal, -along).length() * (dist / along);
				if (off < RADIUS[focus] * 1.1) next.push(slug);
			}
		}
		if (next.join() !== hidden.join()) hidden = next;
	}

	// Names on the chart, each put beside its body where it overlaps no other name or body's
	// mark (a body near enough fills more than its ring, so its disc is kept clear too). A name
	// with nowhere to go hides; its ring stays, and hovering it, or focusing the body, shows it.
	const TAG_H = 13;
	const isMoon = (slug: string) => MOONS.some(([s]) => s === slug);
	/** First choice goes first: the body in focus, the planets, the rest, and the suns last
	 * (they're plain to see without their names). */
	const tagOrder = $derived(
		[
			...(focus ? [focus] : []),
			...PLANETS.map((p) => p.slug),
			'chromium',
			'hielo',
			...(inGonhirrim ? MOONS.map(([s]) => s) : []),
			'yellow',
			'red'
		].filter((slug, i, all) => all.indexOf(slug) === i)
	);
	const tagWidth: Record<string, number> = $state({});
	let tagPlace = $state<Record<string, Placement>>({});
	const tagScreen = new THREE.Vector3();
	function layoutTags() {
		if (windowView || !labels || !camera) return;
		const { width, height } = viewport.current;
		if (!width || !height) return;
		const perPx = height / 2 / Math.tan((camera.fov * DEG) / 2);
		const slugs: string[] = [];
		const items: LabelInput[] = [];
		const add = (slug: string, at: THREE.Vector3, ring: number, radius: number) => {
			tagScreen.copy(at).project(camera!);
			if (tagScreen.z > 1 || Math.abs(tagScreen.x) > 1.1 || Math.abs(tagScreen.y) > 1.1) return;
			const disc = (radius / at.distanceTo(camera!.position)) * perPx;
			slugs.push(slug);
			items.push({
				x: ((tagScreen.x + 1) / 2) * width,
				y: ((1 - tagScreen.y) / 2) * height,
				w: tagWidth[slug] || 80,
				h: TAG_H,
				r: Math.max(ring, disc) + 1
			});
		};
		for (const slug of tagOrder) {
			const g = refs[slug];
			if (!g || hidden.includes(slug)) continue;
			add(slug, g.getWorldPosition(labelAt), isMoon(slug) ? 5 : 9, RADIUS[slug] ?? 0);
		}
		add('ship', shipAt, 4, 0);
		// Close spots first; failing those, further out with a leader line, so most names show.
		const laid = layoutLabels(items, { width, height }, [22, 46]);
		const next: Record<string, Placement> = {};
		slugs.forEach((slug, i) => (next[slug] = laid[i]));
		const same = (a: Placement | undefined, b: Placement | undefined) =>
			a && b ? a.dx === b.dx && a.dy === b.dy : a === b;
		const keys = new Set([...Object.keys(next), ...Object.keys(tagPlace)]);
		if ([...keys].some((k) => !same(next[k], tagPlace[k]))) tagPlace = next;
	}
	/** Where a name sits, from its mark's centre; unplaced yet, to the right. */
	function tagStyle(slug: string, ring: number) {
		const p = tagPlace[slug];
		const dx = p ? p.dx : ring + 6;
		const dy = p ? p.dy : -TAG_H / 2;
		return `left: calc(50% + ${dx}px); top: calc(50% + ${dy}px)`;
	}
	/** For a name set further out than beside its mark: a line from the mark's edge to the
	 * nearest point of the name. */
	function leader(slug: string, ring: number) {
		const p = tagPlace[slug];
		if (!p) return null;
		const w = tagWidth[slug] || 80;
		const nx = Math.min(Math.max(0, p.dx), p.dx + w);
		const ny = Math.min(Math.max(0, p.dy), p.dy + TAG_H);
		const len = Math.hypot(nx, ny);
		if (len < ring + 14) return null;
		const k = (ring + 2) / len;
		return { x1: nx * k, y1: ny * k, x2: nx * (1 - 3 / len), y2: ny * (1 - 3 / len) };
	}


	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') focus = null;
	}

	onDestroy(() => {
		chromiumPath.dispose();
		rings.forEach((r) => r.dispose());
		[yellowLine, redLine, chromiumLine].forEach((m) => m.dispose());
	});
</script>

<svelte:window {onkeydown} />

{#snippet label(slug: string, name: string, kind = 'planet')}
	{@const line = leader(slug, kind === 'moon' ? 5 : 9)}
	<HTML center zIndexRange={[20, 0]}>
		<button
			class="tag tag-{kind}"
			class:on={focus === slug}
			class:gone={hidden.includes(slug) || windowView}
			class:bare={!labels}
			onclick={() => (focus = slug)}
		>
			{#if line}
				<svg class="leader" aria-hidden="true"><line {...line} /></svg>
			{/if}
			<span class="ring"></span><span
				class="name"
				class:hidden={tagPlace[slug] === null}
				style={tagStyle(slug, kind === 'moon' ? 5 : 9)}
				bind:clientWidth={tagWidth[slug]}>{name}</span
			>
		</button>
	</HTML>
{/snippet}

<T.PerspectiveCamera bind:ref={camera} makeDefault position={HOME_CAM.toArray()} fov={45} near={0.05} far={8000}>
	<OrbitControls
		bind:ref={controls}
		enableDamping
		enabled={!windowView}
		minDistance={focus ? RADIUS[focus] * 1.3 : 20}
		maxDistance={2500}
	/>
</T.PerspectiveCamera>
<StarField count={lite ? 3000 : 5000} />

<!-- The ship, on the chart: a small, quiet marker where it orbits, shown only with the labels
     (with them off, the view is left to nature). Tap it to look at the body it's round. -->
<T.Group bind:ref={shipMarker}>
	{#if !windowView && labels}
		<HTML center zIndexRange={[21, 0]}>
			<button class="ship" onclick={() => (focus = ship)} aria-label="The Kontularien">
				<i></i><span class:hidden={tagPlace.ship === null} style={tagStyle('ship', 4)} bind:clientWidth={tagWidth.ship}
					>Kontularien</span
				>
			</button>
		</HTML>
	{/if}
</T.Group>
<T.AmbientLight intensity={0.05} />

<!-- Orbit lines are the chart's: out of the window there are none. -->
<!-- The suns: each light fades out before it reaches the other sun's inner planets, so a planet
     is lit mostly by its own sun; those between the suns catch some of both. -->
<T.Group bind:ref={refs.yellow} position={YELLOW_AT}>
	<Sun look={YELLOW_SUN} radius={SUN_RADIUS} intensity={1.6} reach={SUN_REACH} />
	{@render label('yellow', 'Yellow Sun', 'sun')}
</T.Group>
<T.Group bind:ref={refs.red} position={RED_AT}>
	<Sun look={RED_SUN} radius={SUN_RADIUS} intensity={1.6} reach={SUN_REACH} />
	{@render label('red', 'Red Sun', 'sun')}
</T.Group>

{#each PLANETS as p, i (p.slug)}
	{@const sun = sunAt(p.sun)}
	<Orbit position={sun} period={period(p.distance)} phase={(p.phase * Math.PI) / 180} tilt={p.tilt} rate={clock}>
		<T.LineLoop geometry={rings[i]} material={p.sun === 'yellow' ? yellowLine : redLine} visible={!windowView} />
		<T.Group bind:ref={refs[p.slug]} position={[p.distance * D, 0, 0]}>
			{#if p.slug === 'didymus'}
				<!-- The twins circle each other, each keeping its break face to the other. -->
				<Orbit period={200} rate={clock}>
					{#key size('didymus-prime')}
						<Planet rate={clock}
							slug="didymus-prime"
							maps={size('didymus-prime')}
							position={[-0.75 * SIZE, 0, 0]}
							{...looks(DIDYMUS_PRIME)}
							shape={DIDYMUS_PRIME.shape}
							nightLights
							{sun}
							face={90}
							pins={pinsFor('didymus-prime')}
							{onpin}
						/>
					{/key}
					{#key size('didymus')}
						<Planet rate={clock} slug="didymus" maps={size('didymus')} position={[1.05 * SIZE, 0, 0]} {...looks(DIDYMUS)} nightLights {sun} face={-90} />
					{/key}
				</Orbit>
			{:else if p.slug === 'gonhirrim'}
				{#key size('gonhirrim')}
					<T.Group bind:ref={axes.gonhirrim} rotation.z={-(p.axis ?? 0) * DEG}>
						<Planet rate={clock} slug="gonhirrim" maps={size('gonhirrim')} {...looks(p.look, 1)} {sun} face={40} spin={spinOf(p)} />
					</T.Group>
				{/key}
				{#each MOONS as [slug, m] (slug)}
					<Orbit period={m.orbit!.period} phase={m.orbit!.phase} tilt={m.orbit!.tilt} rate={clock}>
						<T.Group bind:ref={refs[slug]} position={[m.orbit!.distance, 0, 0]}>
							{#key size(slug)}
								<Planet rate={clock} {slug} maps={size(slug)} {...looks(m, 1)} nightLights {sun} face={90} pins={pinsFor(slug)} {onpin} />
							{/key}
							{#if inGonhirrim}{@render label(slug, m.name, 'moon')}{/if}
						</T.Group>
					</Orbit>
				{/each}
			{:else}
				{#key size(p.slug)}
					<T.Group bind:ref={axes[p.slug]} rotation.z={-(p.axis ?? 0) * DEG}>
					<Planet rate={clock}
						slug={p.slug}
						maps={size(p.slug)}
						{...looks(p.look)}
						nightLights={p.nightLights}
						detail={focus === p.slug && (p.slug === 'terran' || p.slug === 'genussa') ? 1 : 0}
						{sun}
						face={p.tidal ? 90 : 0}
						spin={spinOf(p)}
						pins={pinsFor(p.slug)}
						{onpin}
					/>
					</T.Group>
				{/key}
				{#if p.slug === 'hyang-wan'}
					<Orbit period={HYANG_WAN_MOON.orbit!.period} phase={HYANG_WAN_MOON.orbit!.phase} tilt={HYANG_WAN_MOON.orbit!.tilt} rate={clock}>
						<T.Group bind:ref={refs['hyang-wan-moon']} position={[HYANG_WAN_MOON.orbit!.distance * SIZE, 0, 0]}>
							<Planet rate={clock} slug="hyang-wan-moon" maps="far" {...looks(HYANG_WAN_MOON)} face={90} {sun} />
						</T.Group>
					</Orbit>
				{/if}
			{/if}
			{@render label(p.slug, p.slug === 'didymus' ? 'Didymus' : p.look.name)}
		</T.Group>
	</Orbit>
{/each}

<!-- Chromium, the dark planet, on its figure-eight round both suns. -->
<T.LineLoop geometry={chromiumPath} material={chromiumLine} visible={!windowView} />
<T.Group bind:ref={chromium}>
	<T.Group bind:ref={refs.chromium}>
		{#key size('chromium')}
			<Planet rate={clock} slug="chromium" maps={size('chromium')} {...looks(CHROMIUM)} sun={chromiumSun} spin={0.003} />
		{/key}
		{@render label('chromium', 'Chromium')}
	</T.Group>
</T.Group>

<!-- The belt, between the suns and nearer the Yellow one, with Hielo in it. It orbits nothing. -->
<T.Group bind:ref={refs.hielo} position={HIELO_AT}>
	{#key size('hielo')}
		<Planet rate={clock} slug="hielo" maps={size('hielo')} {...looks(HIELO)} nightLights sun={YELLOW_AT} face={-160} spin={0.002} />
	{/key}
	{@render label('hielo', 'Hielo')}
</T.Group>
<AsteroidBelt
	centre={YELLOW_AT}
	radius={BELT.radius}
	arc={BELT.arc}
	width={BELT.width}
	thickness={BELT.thickness}
	count={lite ? 3500 : 9000}
	size={[0.02, 0.3]}
	dust={lite ? 1500 : 2500}
	rate={clock}
	clear={[{ at: HIELO_AT, radius: 3, shield: true }]}
/>

<style>
	.tag {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 0;
		border: 0;
		background: none;
		color: #e8e4d8;
		font: 500 11px/1 var(--font-mono, ui-monospace, monospace);
		text-shadow: 0 0 3px #000, 0 0 6px #000;
		cursor: pointer;
		white-space: nowrap;
		position: relative;
		opacity: 0.85;
	}
	.tag:hover,
	.tag.on {
		opacity: 1;
		color: #ffd58a;
	}
	.ring {
		position: relative;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		border: 1px solid currentColor;
		opacity: 0.55;
		flex: none;
	}
	/* A finger-sized target round the ring. */
	.ring::before {
		content: '';
		position: absolute;
		inset: -12px;
		border-radius: 50%;
	}
	.tag-sun .ring {
		width: 18px;
		opacity: 0;
	}
	.tag-moon {
		font-size: 10px;
		opacity: 0.7;
	}
	.tag-moon .ring {
		width: 10px;
		height: 10px;
	}
	/* A name set out from its body is joined to it by a faint line. */
	.leader {
		position: absolute;
		left: 50%;
		top: 50%;
		width: 1px;
		height: 1px;
		overflow: visible;
		pointer-events: none;
	}
	.leader line {
		stroke: currentColor;
		stroke-width: 1;
		opacity: 0.4;
	}
	.tag.bare .leader {
		display: none;
	}
	/* The ring sits on the body; the name is placed round it (layoutTags). */
	.tag .name,
	.ship span {
		position: absolute;
		height: 13px;
		line-height: 13px;
		white-space: nowrap;
	}
	.tag .name.hidden,
	.ship span.hidden {
		visibility: hidden;
	}
	.tag:not(.gone):hover .name,
	.tag.on:not(.gone) .name {
		visibility: visible;
		z-index: 1;
	}
	.tag.on .ring {
		opacity: 0;
	}
	.tag.gone {
		visibility: hidden;
	}
	/* Labels off: nothing shows, but the finger-sized target stays. */
	.tag.bare .ring,
	.tag.bare .name {
		opacity: 0;
	}
	.ship {
		display: flex;
		align-items: center;
		gap: 5px;
		padding: 8px;
		border: 0;
		background: none;
		color: rgba(77, 232, 224, 0.7);
		font: 500 8.5px/1 var(--font-mono, ui-monospace, monospace);
		letter-spacing: 0.12em;
		text-transform: uppercase;
		text-shadow: 0 0 3px #000;
		cursor: pointer;
		/* The dot sits on the ship, in the middle of a finger-sized target. */
		position: relative;
	}
	.ship i {
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: currentColor;
		box-shadow: 0 0 0 1px #000;
	}
</style>
