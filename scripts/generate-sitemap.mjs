#!/usr/bin/env node
import { writeFileSync, mkdirSync } from 'fs';
import { resolve } from 'path';

// Minimal sitemap generator for static known routes
const SITE_URL = process.env.SITE_URL || process.env.VERCEL_URL || 'https://plan-a-tour.example.com';

// Known public routes (keep in sync with App.tsx)
const routes = [
  '/',
  '/discover',
  '/plans',
  '/partners',
  '/create-plan',
  '/profile',
  '/auth',
  '/forgot-password',
  '/reset-password',
  '/communities',
  '/messages',
  '/trip-dashboard'
];

const urls = routes
  .map((path) => `  <url>\n    <loc>${SITE_URL.replace(/\/$/, '')}${path}</loc>\n    <changefreq>weekly<\/changefreq>\n    <priority>${path === '/' ? '1.0' : '0.7'}<\/priority>\n  <\/url>`) 
  .join('\n');

const xml = `<?xml version="1.0" encoding="UTF-8"?>\n` +
`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n<\/urlset>\n`;

const outDir = resolve(process.cwd(), 'public');
mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, 'sitemap.xml'), xml);

console.log(`Sitemap generated with ${routes.length} routes at public/sitemap.xml for ${SITE_URL}`);
