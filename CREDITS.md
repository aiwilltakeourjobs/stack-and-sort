# Credits

Every third-party file that ships in `public/assets/`, plus the bundled font. All are free for commercial use. Only the files listed here are in the repo, never whole packs. No CraftPix art is used.

| Files | From | Author | License |
|---|---|---|---|
| `public/assets/audio/place1-3` (chip-lay-1..3), `audio/slide` (card-slide-1), `audio/tie` (chips-stack-1) | [Casino Audio 1.1](https://kenney.nl/assets/casino-audio) | Kenney (kenney.nl) | CC0 1.0 |
| `audio/click` (click_002), `error` (error_004), `star` (confirmation_001), `aim` (select_002) | [Interface Sounds](https://kenney.nl/assets/interface-sounds) | Kenney | CC0 1.0 |
| `audio/win` (jingles_PIZZI02), `lose` (PIZZI01), `twist` (PIZZI16), `bosswin` (jingles_STEEL02) | [Music Jingles](https://kenney.nl/assets/music-jingles) | Kenney | CC0 1.0 |
| `music/calm-track.ogg` / `.m4a` (from calm_track-loop.ogg; ending crossfaded into the opening over 3 s, 0.5 s wrap-around pad, re-encoded as Opus 64 kbps and AAC 80 kbps: `tools/music/make-loop.mjs`) | [Calm Track](https://opengameart.org/content/calm-track) on OpenGameArt | pmiller | CC0 1.0 (no credit required; credited anyway) |
| `src/fonts/space-grotesk/SpaceGrotesk-wght.ttf` (SpaceGrotesk[wght].ttf, 136,676 bytes, bundled by Vite into `dist/bundle/`); licence shipped as `public/assets/fonts/OFL-SpaceGrotesk.txt` | [google/fonts: ofl/spacegrotesk](https://github.com/google/fonts/tree/main/ofl/spacegrotesk) | The Space Grotesk Project Authors | SIL Open Font License 1.1 |

Each sound effect `.m4a` is an AAC copy of the `.ogg` with the same name (macOS `afconvert`), for browsers without Ogg Vorbis. The music's `.ogg` is Opus and its `.m4a` AAC, picked the same way (Ogg Opus support, else AAC).

The sounds come from Kenney packs already downloaded for our earlier games. New downloads for this game, each with the user's approval: the font (2026-12-13) and the music, `calm_track-loop.ogg` only (2026-12-15, picked by the owner to replace wipics' "Calm Loop").

Made in code for this game, with no third-party source:
- every 3D piece: clay slabs, emblems, wraps, the shelf unit, ribbons, padlocks, the conveyor, cubbies and the room (Three.js geometry, `src/three/`)
- the UI: paper-tag panels in CSS, plus the line icons, stars and tutorial hand as inline SVG (`src/icons.js`)

Engine: [three.js](https://threejs.org) 0.187.0 (MIT), bundled.
