// Elliptical orbits: where a body is along its ellipse at a given moment.

import * as THREE from 'three';

/**
 * Solves Kepler's equation for an orbit of eccentricity `ecc`, given the mean anomaly (the
 * angle it would have reached on a circle at an even pace, radians). Returns the true anomaly
 * (its actual angle round the focus from the nearest point) and its distance from the focus as
 * a fraction of the semi-major axis. Near the focus it moves faster, far out slower.
 */
export function kepler(mean: number, ecc: number): { angle: number; r: number } {
	if (!ecc) return { angle: mean, r: 1 };
	let e = mean;
	for (let i = 0; i < 6; i++) e -= (e - ecc * Math.sin(e) - mean) / (1 - ecc * Math.cos(e));
	const angle =
		2 * Math.atan2(Math.sqrt(1 + ecc) * Math.sin(e / 2), Math.sqrt(1 - ecc) * Math.cos(e / 2));
	return { angle, r: 1 - ecc * Math.cos(e) };
}

/** Distance from the focus at true anomaly `angle`, as a fraction of the semi-major axis. */
export function radiusAt(angle: number, ecc: number): number {
	return (1 - ecc * ecc) / (1 + ecc * Math.cos(angle));
}

/**
 * The orbit's path, in its own plane, with the focus at the origin and the nearest point in
 * direction `peri` (radians, turned the way three.js turns about y: +x toward -z).
 */
export function ellipsePath(
	distance: number,
	ecc: number,
	peri: number,
	steps = 256
): THREE.BufferGeometry {
	const pts: THREE.Vector3[] = [];
	for (let i = 0; i < steps; i++) {
		const a = (i / steps) * Math.PI * 2;
		const r = distance * radiusAt(a, ecc);
		pts.push(new THREE.Vector3(r * Math.cos(peri + a), 0, -r * Math.sin(peri + a)));
	}
	return new THREE.BufferGeometry().setFromPoints(pts);
}
