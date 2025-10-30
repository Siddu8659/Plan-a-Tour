#!/usr/bin/env node
import { writeFileSync, mkdirSync } from 'fs';
import { resolve } from 'path';

const SITE_URL = process.env.SITE_URL || process.env.VERCEL_URL || 'https://plan-a-tour.example.com';

const robots = `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL.replace(/\/$/, '')}/sitemap.xml\n`;

const outDir = resolve(process.cwd(), 'public');
mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, 'robots.txt'), robots);

console.log(`robots.txt generated at public/robots.txt with sitemap for ${SITE_URL}`);
