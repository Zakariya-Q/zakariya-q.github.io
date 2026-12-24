# The mound

A C++20 program that builds the termite mound on the home page. A browser can't run C++ directly, so this runs once on your computer and writes compact files that the page draws.

```bash
npm run mound              # full quality, about six minutes on two cores
npm run mound -- --quick   # a rough version for trying things out
npm run build && npm run stills && npm run build
```

You need `g++` or `clang++` with C++20, and `ffmpeg`.

## What it does

1. **Shape** (`shape.hpp`): thirteen joined peaks with buttresses, like the mounds of *Odontotermes obesus*.
2. **Rain** (`grid.hpp`): about 200,000 drops run down it, cutting gullies and leaving soil at the foot.
3. **Digging** (`shape.hpp`): the broken entrance, the tunnel, side galleries and five chambers.
4. **Things** (`objects.hpp`): logger, cables, sensor disc, fungus combs, stones, grass and one worker termite.
5. **Light** (`light.hpp`, `bvh.hpp`): rays from every point find the sun, the sky, the chamber lamps, and light that has bounced off up to four walls.
6. **Files** (`main.cpp`): a desktop version and a lighter one for phones, plus the camera's route.

The mound's form follows the real animal's. The route inside is invented for this site, and it is not a survey of a nest.

## Sound

`sound/sound.cpp` makes every sound from arithmetic, with no recordings. `npm run sound` rebuilds them in about ten seconds.

| File | Where | What |
|---|---|---|
| `evening` | Outside | Wind in dry grass and distant crickets. It is muffled as you go in |
| `tunnel` | Everywhere inside | A low hush and a faint patter of feet |
| `water` | Pool | A thin trickle. Each drip matches a ripple you can see |
| `shafts` | Five shafts | Air across five openings, one note for each |
| `garden` | Fungus gardens | Two voices playing nearly the same tune, one on each side |
| `drawing` | Line drawing | Single clear tones with space around them |
| `cues` | | Drips, the chime for reaching a chamber, and the knock for a tap |

The page is silent until someone presses Sound. `src/scripts/mound/sound.ts` mixes the sounds by where the camera is. To change which chamber has which sound, edit `chamberSounds` in `src/data/journey.ts`.

## Add a chamber for a new project

1. In `shape.hpp`, add a point to `route` and an entry to `chambers`.
2. In `cameraKeys` in `main.cpp`, add a stop whose name is the project's file name.
3. In `src/data/journey.ts`, add one line saying what the visitor sees there.
4. Run the commands above.

A project without a chamber still appears everywhere else on the site.

Mesh compression is by [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT), in `third_party/`.
