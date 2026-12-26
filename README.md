# Game Box

Play: https://yasserbahaa98.github.io/game-box/

Tiny 3D games for a very small child: simple to play, silly choices, nobody loses, lots of things go boom.
One page with a grid of games, one app to install, no ads, no accounts. All art and sound is made in code.

| Game | What happens |
|---|---|
| Hungry Hole | Drag a hungry hole around, swallow things, grow and pick powers. Spit to break what is too big |
| Dino Babies | Pick an egg, rub it open, wash the baby, drag food to it: every food does something else |
| Penguin Slide | Draw slides with a finger, in slippery ice, bouncy jelly or speedy rainbow |
| Monster Band | Drag monsters onto a stage. Each plays its own part; change the music, tap for solos |
| Crazy Cars | Build a car from silly parts, then choose how to get past walls, lakes and canyons |
| Zoo Racers | Pick an animal and something to drive, steer, throw pies |
| Smash Truck | A monster truck drives into everything and grows. Hold for turbo |
| Critter Sling | Hold to pull, let go to fling an animal at a tower |
| Flip Bike | Tap to jump, hold in the air to flip |
| Balloon Plane | Hold to climb, pop balloons, loop through rings |
| Muddy Zoo | Hold to hose messy animals clean |
| Night Line | Drive a night train ([details](games/night-line/README.md)) |
| Dino Feast | Fly a cockatoo and feed baby dinosaurs ([details](games/dino-feast/README.md)) |

## Commands

```bash
npm install
npm run dev                              # http://localhost:5173
npm run check                            # build, then open and play every game; fails if one is broken
npm run new-game -- my-game "My Game"    # start a new game (add --blank for an empty page)
npm run thumbs -- my-game                # take its picture for the grid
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
