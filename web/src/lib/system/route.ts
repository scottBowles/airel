import { GONHIRRIM_MOONS } from './bodies';

export type Stop = {
	id: string;
	name: string;
	kicker: string;
	/** Its size on the route (px). */
	dot: number;
	tint: string;
	moons?: boolean;
	belt?: boolean;
};

/**
 * Every body, in the order of the line it lies along: from the Yellow Sun out, through the
 * belt, and in to the Red Sun.
 */
export const ROUTE: Stop[] = [
	{ id: 'yellow', name: 'Yellow Sun', kicker: 'A sun', dot: 14, tint: '#ffd36b' },
	{ id: 'magmus', name: 'Magmus', kicker: 'Yellow Sun', dot: 8, tint: '#ff8a3c' },
	{ id: 'felucia', name: 'Felucia', kicker: 'Yellow Sun', dot: 9, tint: '#c9a36a' },
	{ id: 'terran', name: 'Terran', kicker: 'Yellow Sun', dot: 10, tint: '#6aa6d8' },
	{ id: 'hyang-wan', name: 'Hyang Wan', kicker: 'Yellow Sun', dot: 9, tint: '#c8b090' },
	{
		id: 'gonhirrim',
		name: 'Gonhirrim',
		kicker: 'Yellow Sun',
		dot: 13,
		tint: '#d0924e',
		moons: true
	},
	{ id: 'hielo', name: 'Hielo', kicker: 'In the belt', dot: 7, tint: '#bfe3f0', belt: true },
	{ id: 'chromium', name: 'Chromium', kicker: 'Between the suns', dot: 7, tint: '#9aa0aa' },
	{ id: 'mystra', name: 'Mystra', kicker: 'Red Sun', dot: 9, tint: '#b79ae0' },
	{ id: 'genussa', name: 'Genussa', kicker: 'Red Sun', dot: 10, tint: '#d99a70' },
	{ id: 'janus', name: 'Janus', kicker: 'Red Sun', dot: 9, tint: '#e0b070' },
	{ id: 'didymus', name: 'Didymus', kicker: 'Red Sun', dot: 7, tint: '#c98a62' },
	{ id: 'red', name: 'Red Sun', kicker: 'A sun', dot: 14, tint: '#ff5a3a' }
];

export const MOON_STOPS = Object.entries(GONHIRRIM_MOONS).map(([id, m]) => ({
	id,
	name: m.name,
	kicker: 'Moon of Gonhirrim'
}));

/** Any body on the route, or a moon of Gonhirrim, by its slug. */
export const stopById = (id: string | null) => [...ROUTE, ...MOON_STOPS].find((b) => b.id === id);
