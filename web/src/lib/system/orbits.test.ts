import { describe, expect, it } from 'vitest';
import { kepler, radiusAt } from './orbits';

describe('kepler', () => {
	it('is a circle at an even pace with no eccentricity', () => {
		expect(kepler(1.2, 0)).toEqual({ angle: 1.2, r: 1 });
	});

	it('is nearest at the start and furthest halfway round', () => {
		const near = kepler(0, 0.1);
		expect(near.angle).toBeCloseTo(0);
		expect(near.r).toBeCloseTo(0.9);
		const far = kepler(Math.PI, 0.1);
		expect(Math.abs(far.angle)).toBeCloseTo(Math.PI);
		expect(far.r).toBeCloseTo(1.1);
	});

	it('runs ahead of an even pace near the focus', () => {
		expect(kepler(0.5, 0.1).angle).toBeGreaterThan(0.5);
	});

	it('agrees with the ellipse it draws', () => {
		for (const m of [0.3, 1.7, 2.9, 4.4, 5.8]) {
			const { angle, r } = kepler(m, 0.08);
			expect(r).toBeCloseTo(radiusAt(angle, 0.08), 6);
		}
	});
});
