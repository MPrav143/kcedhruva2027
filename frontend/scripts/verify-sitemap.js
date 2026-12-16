import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distSitemapPath = path.resolve(__dirname, '../dist/sitemap.xml');
const publicSitemapPath = path.resolve(__dirname, '../public/sitemap.xml');
const robotsPath = path.resolve(__dirname, '../dist/robots.txt');

function validateSitemap(filePath) {
  console.log(`\nValidating: ${filePath}`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`File does not exist: ${filePath}`);
  }
  const xml = fs.readFileSync(filePath, 'utf-8');

  if (!xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) {
    throw new Error('Missing or invalid XML declaration at beginning');
  }
  if (!xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')) {
    throw new Error('Missing sitemaps.org urlset namespace');
  }
  if (!xml.trim().endsWith('</urlset>')) {
    throw new Error('Missing closing </urlset> tag');
  }

  const urlBlocks = xml.match(/<url>[\s\S]*?<\/url>/g) || [];
  console.log(`Found ${urlBlocks.length} <url> blocks.`);

  let errors = 0;
  urlBlocks.forEach((block, idx) => {
    const locMatch = block.match(/<loc>(https:\/\/kcekalam\.in(\/[^<]*)?)<\/loc>/);
    if (!locMatch) {
      console.error(`[Error] Entry ${idx}: Invalid or non-https://kcekalam.in/ loc:`, block);
      errors++;
      return;
    }
    const url = locMatch[1];
    
    // Check lastmod
    const lastmodMatch = block.match(/<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/);
    if (!lastmodMatch) {
      console.error(`[Error] Entry ${idx} (${url}): Invalid or missing YYYY-MM-DD lastmod`);
      errors++;
    }

    // Check changefreq
    const changefreqMatch = block.match(/<changefreq>(always|hourly|daily|weekly|monthly|yearly|never)<\/changefreq>/);
    if (!changefreqMatch) {
      console.error(`[Error] Entry ${idx} (${url}): Invalid changefreq`);
      errors++;
    }

    // Check priority
    const priorityMatch = block.match(/<priority>(0\.\d|1\.0)<\/priority>/);
    if (!priorityMatch) {
      console.error(`[Error] Entry ${idx} (${url}): Invalid priority`);
      errors++;
    }

    // Check that admin/login/signup/private routes are NOT present
    if (url.includes('/admin') || url.includes('/login') || url.includes('/signup') || url.includes('/dashboard')) {
      console.error(`[Error] Entry ${idx} (${url}): Private/Admin route found in sitemap!`);
      errors++;
    }
  });

  if (errors > 0) {
    throw new Error(`Validation failed with ${errors} errors in ${filePath}`);
  }
  console.log(`Verification PASSED for ${filePath}`);
}

function validateRobots(filePath) {
  console.log(`\nValidating: ${filePath}`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`File does not exist: ${filePath}`);
  }
  const txt = fs.readFileSync(filePath, 'utf-8');
  if (!txt.includes('Sitemap: https://kcekalam.in/sitemap.xml')) {
    throw new Error('robots.txt does not contain Sitemap: https://kcekalam.in/sitemap.xml');
  }
  if (!txt.includes('User-agent: *')) {
    throw new Error('robots.txt does not specify User-agent: *');
  }
  if (!txt.includes('Allow: /')) {
    throw new Error('robots.txt does not contain Allow: /');
  }
  console.log('Verification PASSED for robots.txt');
}

validateSitemap(publicSitemapPath);
validateSitemap(distSitemapPath);
validateRobots(robotsPath);
console.log('\nALL SITEMAP AND ROBOTS.TXT CHECKS PASSED PERFECTLY!\n');

