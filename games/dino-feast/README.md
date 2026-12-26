# Lucky's Dino Feast

A cute, silly 3D game for a young dinosaur fan. Fly **Lucky the cockatoo** around a bright island world,
feed the hungry baby dinosaurs, catch glowing bugs for snacks, and do stunts. *Fastooka!*

One of the games in the Game Box (see the main README for running, installing and deploying).

## How to play (no reading needed)

| Button | What it does |
| --- | --- |
| ◀ ▶ | Hold to turn |
| Wings ↑ / Wings ↓ | Hold to fly up or down (same speed). Let go and Lucky just hovers |
| Fruit | Appears near a hungry dino: Lucky stops, tosses the fruit, and watches it munch and celebrate |
| Bug | Appears near a glowing bug: gobble it as a snack |
| Baby | Appears near lost babies: pick them up and fly them home |
| Swirl | Do a stunt (barrel roll, upside-down flip, and an unlockable loop) |

Fill every dinosaur's belly (the dots in the thought bubble) to finish a level. Dinosaurs ask for different
things: one fruit a few times, fruit in a set order (coloured dots), or a bug (catch one first and Lucky
keeps it in his beak). Some are asleep until Lucky flies by, some wander, and from level 3 a grown-up leads
a little herd. On even levels four lost babies need carrying home to their parent (follow the arrow): two in Lucky's feet, two on his back.

Every now and then a grumpy pterosaur comes for Lucky. When the stunt button glows orange, do a stunt: he gets dizzy and falls
down. Otherwise he bumps Lucky, who tumbles and loses a few snacks (and the bug in his beak). Lucky never plays by himself.

Islands open up as the levels go by, including a snowy island. Every game is a little different: dinosaurs
stand in new places, come in different colours and sizes, the small far islands change kind, and the hills,
trees and weather are shuffled. Look for six hidden eggs (one is way up in
the sky) and swoop through the ring loop for a speed boost. From level 2, a level may bring a cosy dusk
(bugs glow brighter) or a soft rain shower that ends in a rainbow.

Snacks unlock a pink crest (10), a loop-de-loop stunt (25) and a blue crest (40); all six eggs unlock a
purple crest. Tap the crest button at the top to switch colors.

Keyboard (for testing): arrows/A/D to steer, Up/W/Space to fly up, Down/S to fly down, E to feed,
C to catch, X/Shift to stunt.

## Custom "Fastooka!" voice

The catchphrase is synthesized by default. To use a real recording (for example, recorded from the toy),
add `games/dino-feast/fastooka.mp3` and push. The game picks it up automatically.

## Project layout

```
src/
  main.js            entry: fonts, styles, game
  game/              game loop, levels, flight, camera, input, save
  actors/            Lucky, dinosaurs, fruit + thought bubbles, bugs
  world/             islands, water, sky, clouds, volcano, weather, eggs + rings, particles
  ui/                HUD, icons, word bubbles
  audio/             WebAudio sound effects + music (no audio files)
docs/design.md       the original design spec
```
