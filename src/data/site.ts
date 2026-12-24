/** Everything on the site that is about the person rather than one project. Edit this file to update the bio. */
export const site = {
  name: 'Zakariya',
  fullName: 'Syed Mohammad Zakariya Ali Khan',
  role: 'Independent scientific researcher',
  fields: ['Biology', 'Computation', 'Intelligence', 'Instrumentation'],
  headline: 'Exploring the interfaces between living systems and computation.',
  summary: 'Independent scientific researcher exploring biology, environmental sensing, computational methods and reproducible AI-driven research.',
  location: 'Hyderabad, India',
  email: 'zakariyazm12@gmail.com',
  github: 'https://github.com/Zakariya-Q',
  orcid: 'https://orcid.org/0009-0003-7156-0240',
  /** Add a LinkedIn or Google Scholar address here and it appears on the contact page. */
  linkedin: '',
  scholar: '',
};

export const navigation = [
  { label: 'Research', path: 'research/' },
  { label: 'Projects', path: 'projects/' },
  { label: 'Publications', path: 'publications/' },
  { label: 'Notes', path: 'notes/' },
  { label: 'Capabilities', path: 'capabilities/' },
  { label: 'About', path: 'about/' },
  { label: 'Contact', path: 'contact/' },
];

/** Internal link that also works when the site is served from a sub-folder. */
export const link = (path = '') => `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${path}`;
