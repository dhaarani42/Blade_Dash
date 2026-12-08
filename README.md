# VEYRA: EDGE OF MOTION

An original, keyboard-and-mouse 2D arena action game built with HTML5 Canvas, CSS, and vanilla JavaScript.

## Run locally

Open `index.html` in a modern desktop browser. No build step, backend, or package installation is required. The same static files can be deployed to any static hosting provider.

## Controls

- **A / D** or **Left / Right** — Move
- **W / Space / Up** — Jump
- **Shift / K** or **Right mouse button** — Phase dash
- **J / Z** or **Left mouse button** — Sword attack
- **Mouse aim** — Point toward a foe to set the attack or dash direction
- **P / Esc** — Pause or resume
- **M** — Toggle sound

## Combat

Enemies are guarded until you phase-dash through them. The dash crosses foes and grants brief protection; it also has a cooldown. A successful pass breaks the target's guard and reveals a short gold vulnerability window. Attack while the target is exposed and within range. A quick, perfectly timed strike deals bonus damage and immediately refreshes the dash.

The Training Arena has four slower sentinels and introduces the combat loop without a timer. Clear it to unlock the Shattered Arena, which combines faster sentinels, rushers, lancers, moving arena shards, and a multi-hit Warden.

Sound effects are synthesized locally with the Web Audio API. The game has no external runtime dependencies.
