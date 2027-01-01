# Write-Off

A first-person looter-shooter on small, printed planets. Browser, single player. Keyboard and mouse, or touch controls on a phone.

Milestone 1 of 6: two round planets, one gun, one enemy and a ship, with no loading screens.

    npm install
    npm run dev      # play locally
    npm test         # simulation tests, no browser
    npm run build    # one self-contained file: dist/index.html
    npm run trip     # plays the built page in a real browser, saves pictures to shots/

    npm run touch    # plays it with simulated thumbs at iPhone size
    npm run visuals  # pictures of fixed spots and the cost of a frame, for before and after

- `src/data` numbers and content. Tune and add things here.
- `src/world` planets, ground and collision. `src/sim` the game itself, with no drawing or browser code. `src/sim/squad.ts` decides which enemies may attack; `npx vitest run --dir scripts fair --disable-console-intercept` measures whether a person with normal reflexes can keep up with them.
- `src/art` holds every model, built by code when the game starts: `kit.ts` is the modelling workshop, `skins.ts` the hand-drawn surfaces, `signs.ts` anything with words on it, and one file each for enemies, gun, ship, camps and nature. Trees and bushes are branches that fork (`grow.ts`) with sprigs of leaves on cards (`leaves.ts` draws the sprigs); `grown` in `src/render/surface.ts` is their material, with the wind in it. To look at a model alone, run `npx vite` and open `/tools/art.html#grunts`.
- `src/render` draws the 3D world: `view.ts` puts it together, `surface.ts` the ink and comic shading everything uses, `sky.ts` the sky and its light, `mirror.ts` lakes, `particles.ts` dust and smoke, `post.ts` what happens to the finished picture, `fx.ts` the graphics levels. The effects were taken off in Build 29 and come back one at a time (so far: noise); the earlier look is on the branch `full-look`. `src/ui` controls, heads-up display, sound.
- `src/assets/sounds.mp3` holds every sound effect, cut from free CC0 recordings by `tools/sounds/build.py`. `tools/sounds/SOURCES.md` lists where they come from. `node scripts/sound.mjs` renders each game event and prints how loud it is.
- Every spoken line has a recording in `tools/voices/lines`. The build joins them into packs in `dist/voices`, which must be published beside `index.html`; the game fetches a pack only when one of its lines is about to be said. `tools/voices/README.md` says who speaks and how to record new lines. `node scripts/voices.mjs` checks them in a real browser.

## The look

Two hands at work. The Company prints forms: cream paper, typewriter, red stamps. You slap hazard yellow over them: knife-cut shapes, thick ink edges, loud letters.

- `src/ui/style.css` holds all colours, type and shapes as variables at the top. `src/ui/icons.ts` is the icon set. `src/ui/title.ts` films the front page in the real world.
- `tools/brand/logo.mjs` draws the logo, the mark and the app icon from hand-cut letters: `node tools/brand/logo.mjs`. Results are in `brand/`, with PNG icons and the share picture `cover.jpg`.
- `tools/brand/wear.py` paints the worn surfaces (rust, steel, stained paper) and the weathered logo that the game shows.
- `node scripts/portraits.mjs`, then `python3 tools/brand/faces.py`, retakes the talk portraits in the real game. `node scripts/cover.cjs` retakes the share picture. Run `npm run build` before either.
- Type: Protest Strike, Barlow Condensed and Courier Prime, under the licence in `src/ui/brand/OFL.txt`.
- `node scripts/aim.mjs` takes a picture of aiming with each kind of sight.
- `node scripts/look.mjs` takes a picture of every screen at phone, sideways phone and desktop size.
