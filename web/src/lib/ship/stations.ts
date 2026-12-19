// The ship's window is the base; every other screen is projected on its glass, one at a time.
// System is the chart (drawn by the 3D view itself). Chronicle, Database and Kozmo are the app's
// own pages, shown on the glass. Search is a tool: putting it away goes back where you were.

/** The places the console's keys light, in the order they sit on it. */
export const STATIONS = [
	{ id: 'search', label: 'Search' },
	{ id: 'system', label: 'System' },
	{ id: 'chronicle', label: 'Chronicle' },
	{ id: 'database', label: 'Database' },
	{ id: 'kozmo', label: 'Kozmo' }
] as const;

export type Station = (typeof STATIONS)[number]['id'];

/** Stations that show one of the app's pages on the glass, and that page's address. */
export const PAGE_HREF = {
	chronicle: '/chronicle',
	database: '/database',
	kozmo: '/kozmo'
} as const;

export type PageStation = keyof typeof PAGE_HREF;

export const isPageStation = (s: Station | null | undefined): s is PageStation =>
	!!s && s in PAGE_HREF;

/** Speeds of time on the console: paused, then 1×, 10× and 100×. */
export const RATES = [0, 1, 10, 100] as const;
