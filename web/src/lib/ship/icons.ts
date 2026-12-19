// The ship's-window icons, as settled in .ideas/projects/solar-system-3d/ship-icons.md: line art
// on a 24×24 grid (stroke 1.7, round caps and joins); solid shapes carry their own fill.
const SOLID = 'fill="currentColor" stroke="none"';

export const SHIP_ICONS = {
	view: `<path d="M6.5 4h11L21 7.5v9L17.5 20h-11L3 16.5v-9z"/><path d="M3 16.6C8 12.2 14 10.4 21 10.8"/><circle cx="7.5" cy="8.5" r="0.9" ${SOLID}/>`,
	system: `<circle cx="12" cy="12" r="2.6" ${SOLID}/><path d="M17.82 9.86A6.2 6.2 0 1 1 14.14 6.18"/><circle cx="16.38" cy="7.62" r="1.5" ${SOLID}/><path d="M11.13 21.96A10 10 0 1 1 19.43 5.31"/><circle cx="20.66" cy="7" r="1.8" ${SOLID}/>`,
	chronicle: `<path d="M7 7v3.2M7 13.8v3.2"/><circle cx="7" cy="5" r="1.8"/><circle cx="7" cy="12" r="1.8"/><circle cx="7" cy="19" r="2" ${SOLID}/><path d="M11.5 5h8.5M11.5 12h6.5M11.5 19h7.5"/>`,
	database: `<rect x="4" y="3.5" width="16" height="5" rx="1.3"/><rect x="4" y="9.5" width="16" height="5" rx="1.3"/><rect x="4" y="15.5" width="16" height="5" rx="1.3"/><circle cx="7.3" cy="6" r="0.95" ${SOLID}/><circle cx="7.3" cy="12" r="0.95" ${SOLID}/><circle cx="7.3" cy="18" r="0.95" ${SOLID}/><path d="M11 6h5.5M11 12h5.5M11 18h5.5"/>`,
	// Kozmo's pupils (.pu.pa, .pu.pb) swing loose when it comes on: see ShipIcon.svelte.
	kozmo: `<path d="M7.5 2.5H7.57M9.83 2.5H16.5M16.5 2.5a2.5 2.5 0 0 1 2.5 2.5v14a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 19V5a2.5 2.5 0 0 1 2.5-2.5"/><circle cx="12" cy="15.3" r="3.7"/><circle cx="12" cy="15.3" r="1.2" ${SOLID}/><circle cx="8.7" cy="5.6" r="3.3"/><circle class="pu pa" style="transform-origin:8.7px 5.6px" cx="7.95" cy="6.9" r="1.35" ${SOLID}/><circle cx="15.6" cy="6.1" r="2.8"/><circle class="pu pb" style="transform-origin:15.6px 6.1px" cx="16.42" cy="6.67" r="1.35" ${SOLID}/>`,
	time: `<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>`,
	labels: `<path d="M4.5 7h11.8l4.7 5-4.7 5H4.5A1.5 1.5 0 0 1 3 15.5v-7A1.5 1.5 0 0 1 4.5 7z"/><path d="M6.5 12h6.5"/>`,
	hide: `<path d="M3 8V4.5A1.5 1.5 0 0 1 4.5 3H8M16 3h3.5A1.5 1.5 0 0 1 21 4.5V8M21 16v3.5a1.5 1.5 0 0 1-1.5 1.5H16M8 21H4.5A1.5 1.5 0 0 1 3 19.5V16M6.5 6.5l11 11"/>`,
	search: `<path d="M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13M20 20l-4.8-4.8"/>`
} as const;

export type ShipIconName = keyof typeof SHIP_ICONS;
