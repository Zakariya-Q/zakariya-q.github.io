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
6. **Files** (`main.cpp`): a desktop version and a lighter one for phones, plus the camera's route. Each version is split in two. The page loads the outside first, and fetches the chambers while the visitor looks at it.

The mound's form follows the real animal's. The route inside is invented for this site, and it is not a survey of a nest.

## Add a chamber for a new project

1. In `shape.hpp`, add a point to `route` and an entry to `chambers`.
2. In `cameraKeys` in `main.cpp`, add a stop whose name is the project's file name.
3. In `src/data/journey.ts`, add one line saying what the visitor sees there.
4. Run the commands above.

A project without a chamber still appears everywhere else on the site.

Mesh compression is by [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT), in `third_party/`.
