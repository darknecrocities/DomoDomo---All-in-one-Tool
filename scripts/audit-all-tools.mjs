#!/usr/bin/env node
/**
 * Non-stop Full-Scale Playwright Audit across ALL registered DomoDomo tools
 * Tests desktop (1280x800) and mobile (375x812), captures console/page errors,
 * horizontal overflow, broken images, and failure screenshots.
 */
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require(fs.existsSync('/tmp/pw-audit/node_modules/playwright') ? '/tmp/pw-audit/node_modules/playwright' : 'playwright');

const ROOT = process.cwd();
const BASE_URL = process.env.AUDIT_BASE_URL || 'http://127.0.0.1:4173';
const OUT_DIR = process.argv[2] || path.join(ROOT, '.audit-out');
const SCREENSHOT_DIR = path.join(OUT_DIR, 'screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

// Extract all tool IDs from src/engine/registry.ts
const registrySrc = fs.readFileSync(path.join(ROOT, 'src', 'engine', 'registry.ts'), 'utf8');
const toolIds = [...new Set([...registrySrc.matchAll(/id:\s*['"]([a-z0-9-]+)['"]/g)].map(m => m[1]))];
// Fallback: also parse sitemap.xml /tool/<id> if registry uses imported objects
if (toolIds.length < 50 && fs.existsSync(path.join(ROOT, 'public', 'sitemap.xml'))) {
  const sitemap = fs.readFileSync(path.join(ROOT, 'public', 'sitemap.xml'), 'utf8');
  for (const m of sitemap.matchAll(/\/tool\/([a-z0-9-]+)<\/loc>/g)) {
    if (!toolIds.includes(m[1])) toolIds.push(m[1]);
  }
}

console.log(`Discovered ${toolIds.length} tool routes to audit at ${BASE_URL}`);

const msPwCache = path.join(process.env.HOME || '', 'Library', 'Caches', 'ms-playwright');
let executablePath;
if (fs.existsSync(msPwCache)) {
  const dirs = fs.readdirSync(msPwCache).filter(d => d.startsWith('chromium_headless_shell-')).sort().reverse();
  for (const d of dirs) {
    const cand = path.join(msPwCache, d, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell');
    if (fs.existsSync(cand)) { executablePath = cand; break; }
  }
}
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const CONCURRENCY = Number(process.env.AUDIT_CONCURRENCY || 6);
const results = [];
let idx = 0;

async function auditTool(context, toolId) {
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text().slice(0, 240));
  });
  page.on('pageerror', err => {
    pageErrors.push(String(err).slice(0, 240));
  });
  page.on('response', res => {
    const u = res.url();
    const isExpectedOffline = u.includes('localhost:11434') || u.includes('localhost:8000') || u.includes('127.0.0.1:8000') || u.includes('127.0.0.1:8765') || u.includes('/api/memory') || u.includes('/fastapi-proxy/') || u.includes('appbuildersph.com/embed');
    if (res.status() >= 400 && !isExpectedOffline) {
      failedRequests.push(`${res.status()} ${u}`);
    }
  });

  const start = Date.now();
  let desktopOverflow = false;
  let mobileOverflow = false;
  let brokenImages = 0;
  let emptyBody = false;
  let hasInteractive = false;
  let status = 'PASS';

  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${BASE_URL}/tool/${toolId}`, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.waitForTimeout(450);

    const desktopCheck = await page.evaluate(() => {
      const textLen = (document.body?.innerText || '').trim().length;
      const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 4;
      const imgs = [...document.querySelectorAll('img')];
      const broken = imgs.filter(img => img.complete && img.naturalWidth === 0).length;
      const interactive = document.querySelectorAll('button, input, textarea, select, canvas').length > 0;
      return { textLen, overflow, broken, interactive };
    });

    emptyBody = desktopCheck.textLen < 40;
    desktopOverflow = desktopCheck.overflow;
    brokenImages = desktopCheck.broken;
    hasInteractive = desktopCheck.interactive;

    // Mobile viewport check
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(200);
    mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 4);

    if (pageErrors.length > 0 || emptyBody || brokenImages > 0 || failedRequests.length > 0) {
      status = 'FAIL';
    } else if (consoleErrors.length > 0 || desktopOverflow || mobileOverflow || !hasInteractive) {
      status = 'WARN';
    }

    if (status === 'FAIL') {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${toolId}.png`), fullPage: false });
    }
  } catch (err) {
    status = 'FAIL';
    pageErrors.push(`NAVIGATION_ERROR: ${String(err).slice(0, 200)}`);
  } finally {
    await page.close();
  }

  return {
    toolId,
    status,
    ms: Date.now() - start,
    emptyBody,
    hasInteractive,
    desktopOverflow,
    mobileOverflow,
    brokenImages,
    pageErrors,
    consoleErrors,
    failedRequests,
  };
}

async function worker() {
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  while (idx < toolIds.length) {
    const myIdx = idx++;
    const toolId = toolIds[myIdx];
    const res = await auditTool(context, toolId);
    results.push(res);
    if ((myIdx + 1) % 25 === 0 || myIdx + 1 === toolIds.length) {
      console.log(`Progress: ${myIdx + 1}/${toolIds.length} audited...`);
    }
  }
  await context.close();
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
await browser.close();

results.sort((a, b) => a.toolId.localeCompare(b.toolId));
const summary = {
  total: results.length,
  pass: results.filter(r => r.status === 'PASS').length,
  warn: results.filter(r => r.status === 'WARN').length,
  fail: results.filter(r => r.status === 'FAIL').length,
  desktopOverflows: results.filter(r => r.desktopOverflow).length,
  mobileOverflows: results.filter(r => r.mobileOverflow).length,
  withPageErrors: results.filter(r => r.pageErrors.length > 0).length,
  withConsoleErrors: results.filter(r => r.consoleErrors.length > 0).length,
  withBrokenImages: results.filter(r => r.brokenImages > 0).length,
};

fs.writeFileSync(path.join(OUT_DIR, 'tool-audit-results.json'), JSON.stringify({ generatedAt: new Date().toISOString(), baseUrl: BASE_URL, summary, results }, null, 2));
console.log('=== Playwright 242-Tool Audit Summary ===');
console.log(JSON.stringify(summary, null, 2));
