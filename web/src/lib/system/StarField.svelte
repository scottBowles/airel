<script lang="ts">
	// Distant stars, fixed in the sky: drawn at infinity (they turn with the view but never shift
	// as the camera moves), each a soft round dot of a steady size in screen pixels. Threlte's
	// <Stars> sizes its points by distance and twinkles them over time, so dots under two pixels
	// wide flickered and swelled as the camera moved.
	import { T, useThrelte } from '@threlte/core';
	import { onDestroy } from 'svelte';
	import * as THREE from 'three';

	let { count = 5000, seed = 11 }: { count?: number; seed?: number } = $props();

	/** Small seeded PRNG (mulberry32), so the sky is the same on every load. */
	function rng(s: number) {
		return () => {
			s |= 0;
			s = (s + 0x6d2b79f5) | 0;
			let t = Math.imul(s ^ (s >>> 15), 1 | s);
			t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
	}

	const { renderer } = useThrelte();
	// svelte-ignore state_referenced_locally
	const geometry = (() => {
		const r = rng(seed);
		const pos = new Float32Array(count * 3);
		const col = new Float32Array(count * 3);
		const size = new Float32Array(count);
		for (let i = 0; i < count; i++) {
			// Uniform on the sphere.
			const z = 2 * r() - 1;
			const a = 2 * Math.PI * r();
			const q = Math.sqrt(1 - z * z);
			pos.set([q * Math.cos(a), z, q * Math.sin(a)], i * 3);
			// Most stars faint, a few bright; a little colour, warm to cool.
			const b = 0.25 + 0.75 * r() ** 4;
			const t = r();
			col.set([b * (0.9 + 0.15 * t), b * 0.95, b * (1.05 - 0.15 * t)], i * 3);
			size[i] = 1.6 + 2.2 * b;
		}
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
		g.setAttribute('color', new THREE.BufferAttribute(col, 3));
		g.setAttribute('size', new THREE.BufferAttribute(size, 1));
		return g;
	})();

	const material = new THREE.ShaderMaterial({
		uniforms: { uPixelRatio: { value: renderer.getPixelRatio() } },
		vertexShader: /* glsl */ `
			attribute float size;
			uniform float uPixelRatio;
			varying vec3 vColor;
			void main() {
				vColor = color;
				// Direction only: turn with the camera, never move with it.
				vec3 v = mat3(viewMatrix) * position;
				gl_Position = projectionMatrix * vec4(v * 1000.0, 1.0);
				gl_Position.z = gl_Position.w * 0.9999; // behind everything
				gl_PointSize = size * uPixelRatio;
			}`,
		fragmentShader: /* glsl */ `
			varying vec3 vColor;
			void main() {
				// A soft round dot, not a square.
				float d = length(gl_PointCoord - 0.5) * 2.0;
				float a = smoothstep(1.0, 0.2, d);
				if (a <= 0.0) discard;
				gl_FragColor = vec4(vColor * a, 1.0);
			}`,
		vertexColors: true,
		transparent: true,
		blending: THREE.AdditiveBlending,
		depthWrite: false
	});

	onDestroy(() => {
		geometry.dispose();
		material.dispose();
	});
</script>

<T.Points {geometry} {material} frustumCulled={false} renderOrder={-1} />
