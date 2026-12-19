# Solar system

The `/system` page draws the Airel system in 3D. A user orbits and zooms the camera, flies to a sun, planet or moon from the Go to… menu or its label, and returns to the overview.

## Sub-features

- `system-camera` orbits with a drag and zooms with the wheel.
- `system-goto` opens the Go to… menu (`role=dialog[name="Bodies"]`) and flies to a body; the header shows its name.
- `system-overview` returns with Escape, the Overview button or "← System".
- `system-rate` changes the speed of time (Pause, 1×, 5×, 20×).
- `system-places` toggles place pins; a pin opens a readout.

## How to get to it (user POV)

- System in the sidebar (NAV-04), or `/system`.
- Go to… in the bottom bar, or a body's label in the scene.

## Driving it with browse.ts

Preconditions: any user, including `anon`. Give it `--timeout 15000`: under software WebGL every step is slow.

```sh
node scripts/browse.ts /system --as player --timeout 15000 --out-dir /tmp/verify-ui/evidence/system --steps ../.claude/skills/verify-ui/features/system.json
```

- **Camera.** `{"drag": [[640,400],[900,300]], "on": "canvas"}` turns the view; `{"wheel": -800, "on": "canvas"}` zooms in. Compare the screenshots before and after.
- **Go to.** `{"click": "role=button[name=\"Go to…\"]"}`, then `{"aria": "role=dialog[name=\"Bodies\"]"}` lists every body. Click one inside the dialog, wait about 3 s for the flight, then `{"expect": "header", "text": "Gonhirrim"}`.
- **Overview.** `{"press": "Escape"}`, wait, then `{"expect": "header", "text": "Overview"}`.

## Gotchas

- Cloud sessions render WebGL with SwiftShader: the 11-step journey takes about a minute, and each screenshot costs seconds. Use `"shot": false` on steps you don't need to see.
- The camera flies with damping, so wait (`{"wait": 3000}`) before judging a screenshot after a drag, wheel or Go to.
- "GPU stall due to ReadPixels" warnings come from screenshots under SwiftShader, not from the app.
- Drag and wheel points are relative to the canvas; the default layout puts the sidebar to its left.
- To see motion frame by frame (the flight, an orbit at 20×, a label jumping), use a `frames` step right after the action; see "Motion, phones and slow devices" in the skill. Keep `every` short: each 16 ms of page time renders a frame, about 0.1 s under SwiftShader.
