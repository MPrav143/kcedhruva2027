import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '../dist');
const sitemapPath = path.resolve(__dirname, '../public/sitemap.xml');
const robotsPath = path.resolve(__dirname, '../public/robots.txt');

if (!fs.existsSync(distDir)) {
  console.error('[postbuild] Error: dist directory not found at', distDir);
  process.exit(1);
}

const indexHtmlPath = path.join(distDir, 'index.html');
if (!fs.existsSync(indexHtmlPath)) {
  console.error('[postbuild] Error: dist/index.html not found');
  process.exit(1);
}
const indexHtmlContent = fs.readFileSync(indexHtmlPath, 'utf-8');

// 1. Copy index.html to 404.html for GitHub Pages fallback
const notFoundPath = path.join(distDir, '404.html');
fs.writeFileSync(notFoundPath, indexHtmlContent, 'utf-8');
console.log('[postbuild] Created dist/404.html for GitHub Pages SPA routing fallback');

// 2. Read sitemap.xml to extract all URLs and create directory index.html files
// so GitHub Pages serves HTTP 200 OK directly for every sitemap URL
if (fs.existsSync(sitemapPath)) {
  const sitemapXml = fs.readFileSync(sitemapPath, 'utf-8');
  const locRegex = /<loc>https:\/\/kcekalam\.in(\/[^<]*)<\/loc>/g;
  let match;
  let createdCount = 0;

  while ((match = locRegex.exec(sitemapXml)) !== null) {
    const rawPath = match[1];
    if (!rawPath || rawPath === '/' || rawPath.trim() === '') continue;

    const cleanPath = rawPath.replace(/^\/+|\/+$/g, '');
    const targetDir = path.join(distDir, cleanPath);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    fs.writeFileSync(path.join(targetDir, 'index.html'), indexHtmlContent, 'utf-8');
    createdCount++;
  }
  console.log(`[postbuild] Generated ${createdCount} static route entrypoints (index.html) for HTTP 200 responses.`);
}

// 3. Verify sitemap.xml and robots.txt in dist/
const distSitemap = path.join(distDir, 'sitemap.xml');
const distRobots = path.join(distDir, 'robots.txt');

if (fs.existsSync(distSitemap)) {
  console.log('[postbuild] Verified dist/sitemap.xml exists');
} else {
  console.warn('[postbuild] WARNING: dist/sitemap.xml not found! Copying from public...');
  fs.copyFileSync(sitemapPath, distSitemap);
}

if (fs.existsSync(distRobots)) {
  console.log('[postbuild] Verified dist/robots.txt exists');
} else {
  console.warn('[postbuild] WARNING: dist/robots.txt not found! Copying from public...');
  fs.copyFileSync(robotsPath, distRobots);
}

console.log('[postbuild] Postbuild completed successfully.');

