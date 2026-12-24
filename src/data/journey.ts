/** One line for each chamber inside the mound, saying what the visitor is looking at. Keys are project file names. */
export const chamberNotes: Record<string, string> = {
  'termite-vibration': 'On the wall: a piezo disc like the ones used in the field.',
  'stream-oxygen': 'In the floor: groundwater, dark and still.',
  'hwin-bench': 'Ahead: five shafts that meet in one chamber.',
  'panmixer-support': 'Below: two fungus gardens with the same number of nodules, in different places.',
  uwip: 'Around you: only a drawing, because nothing here has been built.',
};

/** Which sound belongs to which chamber. A chamber without one keeps the quiet of the tunnel. */
export const chamberSounds = { 'stream-oxygen': 'water', 'hwin-bench': 'shafts', 'panmixer-support': 'garden', uwip: 'drawing' } as const;
