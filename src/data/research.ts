import type { areas } from '../content.config';

type Area = (typeof areas)[number];
export const researchAreas: { id: Area; title: string; text: string; open: string }[] = [
  {
    id: 'biology', title: 'Biological systems and ecology',
    text: 'I study how Odontotermes obesus, a mound-building termite common around Hyderabad, repairs its mound. When a wall is opened, workers arrive, build and stop. The recordings are made in wild mounds, next to written notes and video of what the termites were doing.',
    open: 'When building stops, does it stop at one place or across the colony? My recordings are too few to say, and they do not show that termites communicate through vibration.',
  },
  {
    id: 'sensing', title: 'Environmental sensing and instrumentation',
    text: 'I design and build the loggers I use, and I test them before I trust them. That means bench recordings with no mound, soil with no termites, an inactive mound, and a checksum on every block of data.',
    open: 'How should an alarm level follow a background that drifts?',
  },
  {
    id: 'machine-learning', title: 'Scientific machine learning',
    text: 'I am interested in how a model does somewhere new: a stream it has never seen, a colony it was not trained on. Most of the work is in choosing the test, because a careless split can make a weak model look strong.',
    open: 'When is a water-quality model as good as taking a second sample? That is the pass mark I am working on for HWIN-Bench 2.',
  },
  {
    id: 'computational-biology', title: 'Computational biology',
    text: 'I write small, strict tools for genetic variant data. The current one compares two versions of the same variant file and reports exactly which copies of each allele changed. It has only been tested on made-up data so far.',
    open: 'If a privacy method keeps a variant in the catalogue but changes who carries it, what is lost further down the line?',
  },
  {
    id: 'reproducibility', title: 'Reproducible research and benchmark engineering',
    text: 'I want someone else to be able to rerun my work and get the same numbers. Plans are written before held-out data are opened, code is fixed by its hash, and results that fail are reported or withdrawn.',
    open: 'How much of a published benchmark score comes from the way the data were split?',
  },
];
