import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

// Link-preview crawlers need absolute URLs: build with SITE_URL=https://your.domain (no trailing slash) for production.
// Without it the image URL stays root-relative, which browsers handle but most crawlers don't.
const site = (process.env.SITE_URL || '').replace(/\/$/, '');
const siteUrl = { name: 'site-url', transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', site) };

export default defineConfig({
  plugins: [tailwindcss(), siteUrl],
  build: { rollupOptions: { input: { main: 'index.html', resume: 'resume/index.html' } } }, // two pages: / and /resume/
});
