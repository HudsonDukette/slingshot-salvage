# Slingshot Salvage

A tiny 2D space arcade puzzle game. Pilot a scavenger ship with no engines: drag back to aim, release to launch, and let gravity curve you around planets. Collect every piece of scrap, dodge planets, rocks and drifting debris, then land on the dock. One touch or crash restarts the level at once.

- **Play / buy:** on itch.io - add the page link here when it is live. The game runs in the browser.
- **Price:** $2.99 USD suggested, or pay what you want with a $2.00 minimum.
- **Version:** 1.4
- **Engine:** none. Plain HTML, CSS and JavaScript. No build step.
- **Art and sound:** all drawn and made in code (Canvas 2D and WebAudio). No external assets.

## Features

- 26 hand-made levels (10 to 40 seconds each) with a par time and a 3-star rating
- Daily seeded challenge: the same layout for everyone on the same date, with local best score and best time saved in the browser
- Starmap level select, stars and total progress saved in localStorage
- On-screen hint line with the current level name and your best score for it
- Mouse, touch and keyboard controls, a pause menu, a mute button that remembers, and an automatic pause when the tab loses focus
- Works in desktop Chrome and Firefox, and on phones

## Files

- `game/` - the game. Open `game/index.html` in a browser, or upload this folder to any web host
- `slingshot-salvage-itch.zip` - the same game packed for itch.io (`index.html` is at the root of the zip)
- `cover.png` - 630 x 500 cover image for itch.io
- `screenshots/` - five 1280 x 720 screenshots taken from real play in headless Chromium
- `PAGE.md` - itch.io page copy: title, tagline, description, tags, price, pitch and devlog ideas
- `PROMO.md` - free promotion plan, captions and a 20-second Short script
- `tools/` - small scripts used to draw the cover and retake the screenshots (not needed by players)

## Controls

- **Mouse or touch:** press on the ship, drag back, release. Drag further for more power.
- **Keyboard:** Left/Right or A/D turn the aim, Up/Down or W/S change power, Space or Enter launch.
- **Other keys:** Esc or P pause, R restart the level, M mute. On the starmap use the arrow keys and Enter.

## Rebuild the cover or screenshots (optional)

`tools/` needs Node and Playwright only if you want to redraw the cover or retake the screenshots:

```
cd tools && npm init -y && npm i playwright@1.49.1 && npx playwright install chromium
node make-cover.js
node ci-shots.js
```
