# Zakariya: research portfolio

A static website built with [Astro](https://astro.build) and TypeScript. The termite mound on the home page is shaped and lit by a C++ program in [`mound/`](mound), and drawn live in the browser with WebGL 2. Scrolling or pinching travels inside it, past one chamber for each project.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm run dev        # opens at http://localhost:4321, updates as you edit, and shows drafts
npm run build      # checks types and writes the finished site to dist/
npm run preview    # serves dist/ so you can look at the finished site
```

To run the browser tests, install a test browser once with `npx playwright install chromium`, then:

```bash
npm run build && npm test
```

## Change things

| To change | Edit |
|---|---|
| Name, headline, summary, email, profile links | `src/data/site.ts` |
| Biography and timeline | `src/pages/about.astro` |
| Research areas | `src/data/research.ts` |
| Skills and their evidence | `src/pages/capabilities.astro` |
| Colours, type and spacing | the top of `src/styles/global.css` |

### Add a project

Copy a file in `src/content/projects/`, rename it and edit it. The file name becomes the address. Each `##` heading becomes a section on the page. The build stops with a clear message if a required field is missing.

- `status` must be one of: Concept, In development, Experimental, Under validation, In revision, Complete, Published, Archived.
- `figure` is the picture under the title and `sectionFigures` puts one after a section. The names are in `src/components/figures/index.ts`. Both are optional.
- `order` sets its place in the list.

### Add a publication

Copy `src/content/publications/_template.md` and rename it without the underscore. `status` must be one of: Published, Accepted, Submitted, In revision, Preprint, Dataset, In preparation. Add `doi` only once it works.

### Add a note

Add a Markdown file to `src/content/notes/` with a title, date and summary.

### Drafts

`draft: true` hides an entry from the built site. It still shows, marked as a draft, in `npm run dev`.

### When a repository goes public

In the project file, delete the `public: false` line under its link. Until then the site says "not public yet", so nobody lands on an error page.

## Put it online

**GitHub Pages.** Create a repository called `zakariya-q.github.io` and push this folder to it. In Settings, Pages, choose "GitHub Actions" as the source. Then open Actions, choose "Build and deploy" and press "Run workflow". Pushing alone never publishes.

**Netlify, Vercel or Cloudflare Pages.** Import the repository. The build command is `npm run build` and the output folder is `dist`.

**Your own domain.** Set `SITE_URL`, for example `https://example.org`, when building. On GitHub, add it as a repository variable. It sets the canonical links, social tags and sitemap. For a site in a sub-folder, also set `BASE_PATH`.

## How it is organised

```
src/content/        projects, publications and notes, as Markdown
src/data/           site details, research areas and the numbers behind the figures
src/components/     page parts, with one file for each figure in figures/
mound/              the C++ program that builds the mound
public/mound/       the files it makes, which the browser loads
src/scripts/mound/  draws the mound and moves the camera through it
public/sound/       a soft pad and two effects, all ready-made and public domain (CC0), downloaded when the page opens and played only when someone turns sound on; sources are in src/scripts/mound/sound.ts
src/scripts/hero.ts buttons, scrolling, pinching, sound and the still-image fallback
scripts/stills.mjs  photographs the scene for the still images and social card (npm run stills)
tests/site.mjs      browser tests
```

If you change the opening scene, run `npm run build && npm run stills`. To change the mound itself, or to add a chamber for a new project, see [`mound/README.md`](mound/README.md).

Fonts are [STIX Two Text](https://github.com/stipub/stixfonts) and [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/), both under the SIL Open Font License. They are served with the site, so no request goes to a font company.
