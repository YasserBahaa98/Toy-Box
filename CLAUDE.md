# Game Box

Games for a very small child on an OPPO A6 (landscape, about 785 x 360 page units, slow GPU). See README.md for layout and commands.

## Rules for games
- New games need at least two different things to do, or choices that change what happens; not one button. No reading needed.
- The player plays, not the game. Only the demo behind the title may play itself; an untouched round waits (`g.idle`) and must not win.
- No hand-made levels. Make up the layout, place, goals and surprises anew every round (`shared/places.js`, `dealer`), and check that every layout can be won.
- Things go wrong: crashes, falls, thieves, wrong choices. Use `g.oops()`; it costs something small (time, a friend, a star), never the game. Back on your feet within about 2 seconds, and never the same trap twice in a row.
- No game over. `g.win(g.stars(good, fair))` gives 1 to 3 stars, fewer after many mishaps.
- Rounds of about 1 to 2 minutes that end in a party and a replay button.
- Every game its own theme and its own way of playing (drag, draw, rub, build, steer, make music...). Not only animals and cars.
- `shared/engine.js` has: `drag: true` (`g.finger`), round action buttons (`tap: true`), picture cards (`g.choose`), `g.oops`, `g.stars`.
- Rubbing or dragging must also work as a plain tap: small fingers miss.
- Original characters and names only. Art and sound in code; no image, audio or video files (thumb.jpg is generated).
- `shared/` is a toolbox, not a requirement. Use it when it fits; a very different game can ignore it.
  Put something in `shared/` only when a second game needs it.
- Start every localStorage key with the game's id (one site, shared storage). Use `shared/save.js`.

## Speed
- Budget: 130 draw calls, 120k triangles per frame (`scripts/check.mjs`). A game may raise it with `"budget"` in game.json, with a good reason.
- Every game uses `shared/fast.js` (`makeRenderer`, `makeSky`, `warmUp`). It replaces three's lambert, basic and toon shaders: read its header for what is supported.
- Effects: `makeBits`, `g.sparkle`, `g.confetti`, `g.air(place)`, `g.wake` (shared/show.js). Blood moves them (`shared/spark.js`, `blood/spark`); after a `.blood` change run `npm run blood`. Changed effects must also pass `node scripts/check.mjs --classic`.
- Many copies: `scatter` (still) or `makeCrowd` (moving). Static models: merge with `join`. No shadow maps, no post-processing.
- Don't allocate in the frame loop. Shapes made anew every round: wrap in `once()` (scenery.js), so `clearGroup` frees them.

## Before pushing
- `npm run check` must pass. After editing `shared/`, run it for all games; for one game `node scripts/check.mjs <id>` after a build.
- Look at the game: `node scripts/check.mjs <id> --shots <dir>`.
- Changed how a game looks? `npm run thumbs -- <id>`.
- Pin three.js exactly. Upgrading it touches every game, and Night Line patches its shaders (`games/night-line/src/bend.js`).
- Pushing to `main` publishes the site. Installed apps are tied to its address, so the repo must not be renamed again.
