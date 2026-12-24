import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Set SITE_URL when a custom domain is ready, for example SITE_URL=https://example.org
// Set BASE_PATH only when the site is served from a sub-folder, for example BASE_PATH=/portfolio
export default defineConfig({
  site: process.env.SITE_URL ?? 'https://zakariya-q.github.io',
  base: process.env.BASE_PATH ?? '/',
  trailingSlash: 'always',
  integrations: [sitemap({ filter: (page) => !page.includes('/404') })],
  build: { inlineStylesheets: 'auto' },
  devToolbar: { enabled: false },
  // Only this site's own files may load or run. Astro adds a fingerprint for each inline script and style.
  security: {
    csp: {
      directives: ["default-src 'none'", "connect-src 'self'", "font-src 'self' data:", "img-src 'self'", "base-uri 'none'", "form-action 'none'"],
      scriptDirective: { resources: ["'self'", "'wasm-unsafe-eval'"] }, // the second one lets the mound's unpacker use WebAssembly
      styleDirective: { resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }] }, // chart positions are style attributes
    },
  },
});
