# VEYRA: EDGE OF MOTION

An original, keyboard-and-mouse 2D arena action game built with HTML5 Canvas, CSS, and vanilla JavaScript.

## Run locally

Open `index.html` in a modern desktop browser. No build step, backend, or package installation is required. The same static files can be deployed to any static hosting provider.

## Controls

- **A / D** or **Left / Right** — Move
- **W / Space / Up** — Jump
- **Shift / K** or **Right mouse button** — Phase dash through foes for brief protection and a vulnerability window
- **J / Z** or **Left mouse button** — Sword attack (hold to repeat)
- **Mouse aim** — Point toward a foe to set the attack or dash direction
- **P / Esc** — Pause or resume
- **M** — Toggle sound

## Combat

Attacks deal damage to any foe within range; you do not need to dash before attacking. Hold the attack button to repeat strikes. A phase dash through a foe grants brief protection and reveals a short gold vulnerability window. Strike as the gold signal blooms for bonus damage and an immediate dash refresh. Dashing is optional for basic attacks, but helps you evade and defeat tougher foes faster.

The Training Arena has four slower sentinels and introduces the combat loop without a timer. Clear it to unlock the Shattered Arena, which combines faster sentinels, rushers, lancers, moving arena shards, and a multi-hit Warden.

Sound effects are synthesized locally with the Web Audio API. The game has no external runtime dependencies.
