# Ship controls: icons

The confirmed icon set for the ship's-window controls (prototype rounds six to eleven; the last round is https://claude.ai/artifact/HeToRLyaw98omrdcDCmhdx).

Every icon is drawn on a 24×24 grid as line art: `fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"`. Shapes marked `fill="currentColor" stroke="none"` are solid. Each block below is the SVG's inner markup.

## View: Viewport

Cut corners and a tilted horizon. Not a photo, but it can look like a Windows logo.

```svg
<path d="M6.5 4h11L21 7.5v9L17.5 20h-11L3 16.5v-9z"/><path d="M3 16.6C8 12.2 14 10.4 21 10.8"/><circle cx="7.5" cy="8.5" r="0.9" fill="currentColor" stroke="none"/>
```

## System: Orrery

The sun and its worlds from above, each on its ring: the whole system at once.

```svg
<circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/><path d="M17.82 9.86A6.2 6.2 0 1 1 14.14 6.18"/><circle cx="16.38" cy="7.62" r="1.5" fill="currentColor" stroke="none"/><path d="M11.13 21.96A10 10 0 1 1 19.43 5.31"/><circle cx="20.66" cy="7" r="1.8" fill="currentColor" stroke="none"/>
```

## Chronicle: Log entries

Entries down a line in time, the newest lit. The captain’s log as a list.

```svg
<path d="M7 7v3.2M7 13.8v3.2"/><circle cx="7" cy="5" r="1.8"/><circle cx="7" cy="12" r="1.8"/><circle cx="7" cy="19" r="2" fill="currentColor" stroke="none"/><path d="M11.5 5h8.5M11.5 12h6.5M11.5 19h7.5"/>
```

## Database: Databanks

Stacked memory units with their status lights. Kozmo already “scans the databanks”.

```svg
<rect x="4" y="3.5" width="16" height="5" rx="1.3"/><rect x="4" y="9.5" width="16" height="5" rx="1.3"/><rect x="4" y="15.5" width="16" height="5" rx="1.3"/><circle cx="7.3" cy="6" r="0.95" fill="currentColor" stroke="none"/><circle cx="7.3" cy="12" r="0.95" fill="currentColor" stroke="none"/><circle cx="7.3" cy="18" r="0.95" fill="currentColor" stroke="none"/><path d="M11 6h5.5M11 12h5.5M11 18h5.5"/>
```

## Kozmo: Speaker with eyes

The rig itself: a speaker cabinet with a pair of googly eyes stuck on over its top edge, mismatched, as if the crew did it with glue. Kozmo hears and talks through the cone and sees through the eyes.

```svg
<path d="M7.5 2.5H7.57M9.83 2.5H16.5M16.5 2.5a2.5 2.5 0 0 1 2.5 2.5v14a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 19V5a2.5 2.5 0 0 1 2.5-2.5"/><circle cx="12" cy="15.3" r="3.7"/><circle cx="12" cy="15.3" r="1.2" fill="currentColor" stroke="none"/><circle cx="8.7" cy="5.6" r="3.3"/><circle class="pu pa" style="transform-origin:8.7px 5.6px" cx="7.95" cy="6.9" r="1.35" fill="currentColor" stroke="none"/><circle cx="15.6" cy="6.1" r="2.8"/><circle class="pu pb" style="transform-origin:15.6px 6.1px" cx="16.42" cy="6.67" r="1.35" fill="currentColor" stroke="none"/>
```

## Time: Clock

A plain clock face.

```svg
<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>
```

## Labels: Nameplate

A name plate, like the ones on the ship’s doors. The plainest “labels”.

```svg
<path d="M4.5 7h11.8l4.7 5-4.7 5H4.5A1.5 1.5 0 0 1 3 15.5v-7A1.5 1.5 0 0 1 4.5 7z"/><path d="M6.5 12h6.5"/>
```

## Hide: HUD off

The display’s frame, struck through: clear the glass and just look. It can also read as “full screen”, which is nearly what it does.

```svg
<path d="M3 8V4.5A1.5 1.5 0 0 1 4.5 3H8M16 3h3.5A1.5 1.5 0 0 1 21 4.5V8M21 16v3.5a1.5 1.5 0 0 1-1.5 1.5H16M8 21H4.5A1.5 1.5 0 0 1 3 19.5V16M6.5 6.5l11 11"/>
```

## Googly eyes

Kozmo's pupils carry `class="pu pa"` and `class="pu pb"`, each with `transform-origin` at its eye's centre. They swing loose and settle when the Kozmo station turns on, and again when it is tapped while already on (clear the inline `animation`, force a layout, restore it).

```css
@keyframes goggleA{0%{transform:rotate(0)}14%{transform:rotate(100deg)}34%{transform:rotate(-62deg)}54%{transform:rotate(34deg)}74%{transform:rotate(-14deg)}100%{transform:rotate(0)}}
@keyframes goggleB{0%{transform:rotate(0)}14%{transform:rotate(-115deg)}34%{transform:rotate(55deg)}54%{transform:rotate(-26deg)}74%{transform:rotate(10deg)}100%{transform:rotate(0)}}
.on .pu.pa{animation:goggleA .95s cubic-bezier(.3,.6,.4,1)}
.on .pu.pb{animation:goggleB 1s cubic-bezier(.3,.6,.4,1) .04s}
```

Respect `prefers-reduced-motion` by dropping the animation.
