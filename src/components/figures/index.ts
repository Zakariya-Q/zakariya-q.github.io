import CardNoise from './CardNoise.astro';
import Mound from './Mound.astro';
import Pen from './Pen.astro';
import Pipeline from './Pipeline.astro';
import Slots from './Slots.astro';
import Splits from './Splits.astro';
import Stations from './Stations.astro';
import Trace from './Trace.astro';

/** Names that a project's front matter can use in `figure` and `sectionFigures`. */
export const figures = {
  trace: Trace, mound: Mound, 'card-noise': CardNoise, stations: Stations, splits: Splits, pipeline: Pipeline, slots: Slots, pen: Pen,
} as const;
export type FigureName = keyof typeof figures;
export const figure = (name: string) => {
  if (!(name in figures)) throw new Error(`Unknown figure "${name}". Known figures: ${Object.keys(figures).join(', ')}`);
  return figures[name as FigureName];
};
