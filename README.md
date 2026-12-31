# Write-Off

A first-person looter-shooter on small, printed planets. Browser, single player. Keyboard and mouse, or touch controls on a phone.

Milestone 1 of 6: two round planets, one gun, one enemy and a ship, with no loading screens.

    npm install
    npm run dev      # play locally
    npm test         # simulation tests, no browser
    npm run build    # one self-contained file: dist/index.html
    npm run trip     # plays the built page in a real browser, saves pictures to shots/

    npm run touch    # plays it with simulated thumbs at iPhone size

- `src/data` numbers and content. Tune and add things here.
- `src/world` planets, ground and collision. `src/sim` the game itself, with no drawing or browser code.
- `src/render/view.ts` the only file that draws the 3D world. `src/ui` controls, heads-up display, sound.
