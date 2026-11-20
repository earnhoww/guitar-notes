# Guitar Notes

A local-first songwriting notebook for guitar chord shapes, progressions, and playing notes.

## Run with Docker Compose

```sh
docker compose up --build
```

Open [localhost:8080](http://localhost:8080).

## Run for development

Use Node.js 24 LTS.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite.

## Use the notebook

Create an idea, choose a key if you have one, and open the fretboard visualiser. Click a position or type six positions from low E to high E. Use `x` for mute and `0` for open, as in `x32000`. Separate positions with spaces for frets above 9, as in `x x 10 12 12 10`. In the fretboard, use the arrow keys to move and Enter or Space to select a position.

Choose a suggested chord or enter your own name, then add it to the progression. Select a progression card to edit, duplicate, remove, or move it. A manual role takes priority until you reset it. The example becomes part of your notebook when you edit it.

Ideas autosave in the current browser profile and site address. Use **Export JSON** and **Import JSON** to back up or move ideas between browsers. Import adds to the existing notebook and assigns fresh IDs when needed.

The first version supports one progression per idea and 24 frets in standard tuning. For minor keys, automatic roles cover natural minor plus major V and dominant V7.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
```
