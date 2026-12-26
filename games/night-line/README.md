# 🚂 Night Line

A tap-to-drive 3D train game for young kids, built for **iPad Safari (landscape)** with **Three.js + Vite**.
No asset files at all: every model, texture and sound is generated in code, so the whole game is ~150 KB gzipped.

One of the games in the Game Box (see the main README for running, installing and deploying).

On a keyboard: hold ↑/W to go, ↓/S to brake, H = headlight, L = seat lights, C = switch camera.

The camera sits inside the driver's cab, over the driver's shoulder: he pushes the throttle, pulls the brake, flips the light switches and tugs the horn cord whenever you do.

The track curves left and right and rolls over hills (stations and the bridge sit on straight, flat stretches).

A small **passenger window** (top right) pops up for a few seconds when you press SEATS, and stays up in tunnels or when passengers get scared, so you can watch their carriage light up and their faces change.

Add `?fps` to the URL to show a tiny FPS / draw-call counter.

## How it plays

| Button | What it does |
|---|---|
| 🚂 **GO** (hold) | speeds up while held; let go and the train keeps its speed (max 🚀 60, auto-limited near stations) |
| 🐢 **SLOW** / 🛑 **STOP** (hold) | brakes while held (turns into STOP near a station and glows when *now* is the moment to start braking) |
| 💡 **FRONT** | headlight on/off |
| 🪑 **SEATS** | passenger lights on/off |
| 🚆 / 🧑‍✈️ camera button (left) | swap between the driver's cab view and the outside chase view (remembered) |
| 📯 **horn** | chases animals off the track |
| 🚏 camera strip | (at stations) cab · platform view · inside the carriage |
| 🚩 **LET'S GO!** | depart (orange = some friends still waiting, green = everyone aboard) |

**Mechanics**
1. **Lights** – 3 dark tunnels. Turn the headlight *and* passenger lights on before you enter; turn them off again in daylight for a bonus. Passengers' faces go 😊 → 😢 if it's dark and you forgot.
2. **Speed limits** – road signs change the limit (🐢20 / 🐇40 / 🚀60). The speedometer shows a green band = "just right", yellow = too slow, red = too fast. Match the band.
3. **Stations** – 3 stations. The train auto-slows; tap STOP at the green beacon. Passengers walk on and fill the 24 seats (counter at the top). Use the camera strip to watch them board.
4. **A new line every trip** – stations, tunnels, bridge, village, bends, hills and signs are dealt anew when the page loads (AGAIN reloads it).
5. **Mishaps** – animals wander onto the rails: horn, or BONK. Stay in the red too long and the train hops off the rails, brakes and scares everybody. Nothing drives by itself.
6. **Score + stars** – 1000 points max (speed 300 · lights 270 · stops 240 · friends 150 · comfort 40). ⭐ at 0, ⭐⭐ at 600, ⭐⭐⭐ at 850. Best score is saved in `localStorage`. Nothing is ever "game over".

## Performance notes (iPad-friendly by design)
* ≈ 35–70 draw calls and ≈ 55–60k triangles per frame (measured in real Chrome via DevTools: ~0.6 ms/frame on a desktop GPU at 2× pixel ratio – lots of headroom; only the iPad itself can confirm 60 fps, so open it with `?fps` there).
* Pixel ratio capped at 2, **no shadow maps, no post-processing**, only **one real light** (the headlight `SpotLight`) + a hemisphere light. Window glow, tunnel lamps, headlight cone, carriage lights are all emissive/additive fakes.
* The world is modelled straight and **bent in the vertex shader** (`bend.js`), so frustum culling is off; instead every short object is switched off when its stretch of track is far from the train. The passenger window only draws the train, passengers, ground and sky.
* Trees are built in 250 m **chunks** (instanced, shared geometry/materials); chunks behind or far ahead of the train are switched off, so ~3 of 11 are drawn at any time. Hills, poles, wheels, passengers and sleepers are instanced; scenery props are merged vertex-coloured meshes. Steam and sparks use two fixed-size particle pools (one draw call each).

## Project layout
```
src/main.js        game loop, state machine (menu → playing → station → finish → results), camera rig, rules
src/route.js       makes up the line: route length, curves, hills, stations, speed zones, tunnels, speed steps
src/animals.js     animals on the line
src/bend.js        bends every vertex onto the track at draw time (game logic stays straight)
src/world.js       sky, ground, track, bridge, tunnels, stations, signs, trees, hills, village
src/train.js       locomotive, carriages, wheels, headlight + passenger-light logic
src/cab.js         cab interior (desk, levers, switches, dial, horn cord) + animated driver (two-bone IK arms)
src/passengers.js  instanced passengers, boarding paths, happy/sad faces
src/ui.js          HUD, gauge, banners, results screen
src/audio.js       train sounds on top of shared/synth.js: engine chug, clacks, horn, chimes, jingles, music box
src/scoring.js     point weights, star thresholds, localStorage best
src/fx.js          pooled steam + spark particles
```

Want it easier/harder? Tweak `STEPS`, `ZONES`, `TUNNELS` in `src/route.js` and the thresholds in `src/scoring.js`.
