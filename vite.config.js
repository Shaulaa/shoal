import { defineConfig } from 'vite';

/**
 * Origin the site is served from, for the canonical link and Open Graph tags
 * in index.html (link previews need absolute image URLs). Vercel sets
 * VERCEL_PROJECT_PRODUCTION_URL at build time, previews included; SITE_URL
 * overrides it. Local builds fall back to root-relative URLs.
 */
function siteUrl() {
  const { SITE_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
  const origin = SITE_URL || (VERCEL_PROJECT_PRODUCTION_URL ? `https://${VERCEL_PROJECT_PRODUCTION_URL}` : '');
  return origin.replace(/\/+$/, '');
}

export default defineConfig({
  plugins: [
    {
      name: 'shoal-site-url',
      transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', siteUrl()),
    },
  ],
  build: {
    rolldownOptions: {
      output: {
        // three.js in its own chunk: it rarely changes, so it stays cached across deploys.
        codeSplitting: {
          groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }],
        },
      },
    },
    // The three.js chunk alone is ~590 kB minified (~146 kB gzipped): the floor, not a regression.
    chunkSizeWarningLimit: 650,
  },
});
