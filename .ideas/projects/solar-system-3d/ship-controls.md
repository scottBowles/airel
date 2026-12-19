# Ship's window controls

Decisions from the controls prototypes (rounds 1–13), for when the controls go into the app. The icons are in `ship-icons.md`.

## The model

- The ship's window (View) is the base. System, Chronicle, Database and Kozmo are projected on the glass, one at a time; they don't stack.
- Search is the front of Database.
- The window is what's left when nothing is projected. Being tried: no View button at all; tapping the lit station again turns it off and shows the window.
- Consoles are places, not dialogs: no close (✕) button. You leave one by turning it off or by picking another.

## Settled

- System opens framed on the glass, then expands to fill it. The station row stays on top, so it can still be turned off.
- No Chart/View switcher while a console is up.
- Time, Labels and Hide sit together on one solid dark plate, so they read over any planet. The Time button holds only time.
- Hide clears everything off the glass. A tap on the glass brings it back; a drag (looking around) doesn't.
- Consoles open and close the same way in every concept: the outline draws in, the frosted glass fades up and the rows arrive; closing fades them out. On the projector, the lit lens and its beam light up as well.
- With the console under the window, System filling the glass runs on under the console, so Hide only slides the console away over the chart and the window never shows. The chart keeps to the middle of the visible glass by sliding with the console (transforms only). Growing the chart in step with the console instead looked fine on a desktop but lagged on a phone and showed the window.
- No corner marks on the window.
- Kozmo's googly eyes wobble when it comes on, and again whenever it's tapped.
- Dropped: concept N. Parked: a command palette.

## Chosen for now (December 2026)

Provisional, so the app work can go ahead; to revisit once more of the friends' votes are in. The first vote back picked all three.

- **The console under the window** (L), over the heads-up display (K) and the projector (M).
- **Tap the lit key again** to get back to the window: no View key.
- **Search is typed on the console:** a Search key where View was; tapping it turns the keys into a search line right above your thumb, and the results show on the glass.

Choosing L ties Search to the console: with K or M, Search would need another home (the top corner, or its own key). In the app the console is its own piece, apart from what's projected on the glass, so a different style can replace it later. The prototypes (all three styles, both ways back, all four Search spots) are kept in [`prototypes/`](prototypes/).

## Still open

Until the choice above is confirmed, the three concepts for where the stations live:

- **K, heads-up display:** light station marks on the glass, along the bottom.
- **L, the console under the window:** a strip of lit keys below the glass. Time, Labels and Hide fold into it while a console is up.
- **M, the projector:** a rail with a lens for each station; the lit lens beams its console onto the glass. If M is chosen, it uses the calm style: dark glass lenses, a soft amber glow on the lit one, a dim rail and beam.

## Later

- Each view keeps its own state while you're elsewhere (search text, scroll position, where the chart is looking), so switching back finds it as you left it.
