# Game Box

Play: https://yasserbahaa98.github.io/game-box/

Tiny 3D games for a very small child: silly choices, a new made-up world every round, and plenty of crashes. Nobody ever
gets a game over: you fall, get up and finish with one, two or three stars.
One page with a grid of games, one app to install, no ads, no accounts. All art and sound is made in code.

| Game | What happens |
|---|---|
| Hungry Hole | Drag a hungry hole around a new town, swallow things, grow, pick powers. Mind the bombs and the greedy purple hole |
| Dino Babies | Rub eggs open, wash what comes out, feed it what it wishes for. Smelly socks make it fall over; chase off the thief |
| Penguin Slide | Draw slides in ice, jelly or rainbow over made-up gaps, past sharks, urchins, wind and pecking birds |
| Monster Band | Drag monsters on stage, mix music that is new every time, give the fans who they ask for or dodge tomatoes |
| Crazy Cars | Build a silly car and drive an unknown road: jump rocks, pits and dynamite or fall to pieces, and fetch your friends back |
| Zoo Racers | Race on a new track every time. Pies, shields, lightning; rocks, barrels and cows send you tumbling |
| Smash Truck | Pick a monster truck, smash a random arena, stomp and ram rivals, beat a surprise boss before it flips you over |
| Critter Sling | Pull back, aim and let go at a new tower every time. Each critter has its own trick in the air |
| Flip Bike | Jump, flip and boost over a made-up track. Land on your head and you crash |
| Balloon Plane | Drag to fly through lands you choose, drop water bombs, rescue animals. Crash and the parachute opens |
| Muddy Zoo | Every guest is a different mess: hose, sponge or blower? The wrong tool knocks them over |
| Night Line | Drive a night train on a new railway every trip. Blow the horn for animals on the track, and don't go too fast ([details](games/night-line/README.md)) |
| Dino Feast | Fly a cockatoo, feed baby dinosaurs, and fool the grumpy pterosaur with a stunt ([details](games/dino-feast/README.md)) |

## Blood edition (branch `blood-edition`)

A second release of the whole box. The normal one is on `main` and is not touched by this branch.

What is different: bits, puffs, confetti and sparkles are moved by a small WebAssembly core written in
[Blood](https://github.com/anomalyco/blood) (`blood/spark/spark.blood`). That pays for more to look at: petals, snow, leaves,
embers or fireflies that fit each place and get stirred by whatever drives past, glowing stars when something pops, stars
under small fingers, and confetti drawn inside the game instead of on a second layer over the screen. The games
themselves, their rules and their physics are the same JavaScript as before. If the core can't start, the old effects are used.

* **Try it:** `git switch blood-edition`, then `npm run dev`. Online, `main`'s workflow can put it at `/game-box/blood/`, next to the normal one.
* **Go back:** the normal edition stays at its own address the whole time. To take this one offline, remove the "Blood edition"
  step from `.github/workflows` on `main`. The two keep separate offline files; stars and settings are shared.
* **Changing the core:** edit `blood/spark/spark.blood`, run `npm run blood` (needs Blood; Linux, macOS or WSL) and commit
  `shared/spark.wasm.js` with it. Playing, checking and publishing don't need Blood.

## Commands

```bash
npm install
npm run dev                              # http://localhost:5173
npm run check                            # build, then open and play every game; fails if one is broken
npm run new-game -- my-game "My Game"    # start a new game (add --blank for an empty page)
npm run thumbs -- my-game                # take its picture for the grid
npm run blood                            # rebuild the effects core after changing blood/spark (needs Blood)
```

Pushing to `main` runs the check and then publishes to GitHub Pages. If the check fails, the last good version stays online.

## Layout

```
index.html, home/     the grid
games/<id>/           one folder per game: index.html, game.json, main.js, thumb.jpg
shared/               optional toolbox: fast drawing, engine, sounds, animals, scenery, particles, saving
scripts/              check, thumbnails, new-game starter
public/               app icon, manifest, service worker (sw.js)
```

* **A game is just a folder.** The build and the grid find it on their own; nothing to register.
* **Each game is its own page**, so only the open game uses memory, and games can't break each other while running.
* **`shared/` is optional.** A game can have its own look, controls and libraries. The only thing every page gets is
  `shared/page.js`: the home button and offline support.
* **Updates:** pages are always fetched fresh when online, and the grid checks for a new version whenever someone comes back
  to it, so the installed app updates by itself. **Don't rename the repo:** its name is in the web address, and apps installed
  from an old address never update again.
  After the first visit to the grid every game also works offline.

## Built for a slow phone

The target is an OPPO A6 (720 x 1570 screen). The check fails above 130 draw calls or 120,000 triangles in a frame.
`shared/fast.js` makes three.js itself cheaper: light and colour are worked out per corner instead of per pixel, the sky is
drawn last, and the picture starts at a size every phone can manage. It gets smaller by itself if a phone can't keep up, and
each phone remembers what worked.

**See the real speed on a phone:** on the grid, tap the small version text at the bottom three times quickly. Every game then
shows a line with frames per second. Three more taps switch it off.
