#!/usr/bin/env node
/**
 * Static UI/UX, Monochrome Panda Tech Design System & Anti-AI-Slop Scanner
 * Scans every tool component under src/tools/**\/*.tsx
 */
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const TOOLS_DIR = path.join(ROOT, 'src', 'tools');
const OUT_PATH = process.argv[2] || path.join(ROOT, 'audit-static-report.json');

const FORBIDDEN_GREEN_RE = /\b(?:text|bg|border|from|to|via|ring|stroke|fill|shadow)-(?:green|emerald|lime)-\d{2,3}\b|#(?:10b981|22c55e|34d399|4ade80|16a34a|059669|00ff00|00ff88)\b/gi;
const NEON_PURPLE_GRADIENT_RE = /bg-gradient-to-[a-z]+\s+[^\n"']*(?:from-(?:purple|fuchsia|violet)-\d+[^\n"']*to-(?:pink|cyan|blue|indigo)-\d+)/gi;
const EMOJI_IN_BUTTON_RE = /<button[^>]*>[^<]*[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu;
const IMAGE_CANVAS_CATEGORIES = new Set(['photo', 'design', 'cv']);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.tsx')) out.push(full);
  }
  return out;
}

const files = walk(TOOLS_DIR);
const results = [];
const summary = {
  totalFiles: files.length,
  filesWithIssues: 0,
  greenViolations: 0,
  neonGradientViolations: 0,
  emojiButtonViolations: 0,
  objectUrlLeakRisks: 0,
  missingZoomControls: 0,
  byCategory: {},
};

for (const file of files) {
  const rel = path.relative(ROOT, file);
  const category = rel.split(path.sep)[2] || 'unknown';
  const src = fs.readFileSync(file, 'utf8');

  const greenMatches = [...new Set(src.match(FORBIDDEN_GREEN_RE) || [])];
  const neonMatches = [...new Set(src.match(NEON_PURPLE_GRADIENT_RE) || [])];
  const emojiMatches = [...new Set(src.match(EMOJI_IN_BUTTON_RE) || [])];

  const hasCreateObjectUrl = /URL\.createObjectURL\s*\(/.test(src);
  const hasRevokeObjectUrl = /URL\.revokeObjectURL\s*\(/.test(src);
  const objectUrlLeakRisk = hasCreateObjectUrl && !hasRevokeObjectUrl;

  const isCanvasTool = IMAGE_CANVAS_CATEGORIES.has(category) && /<canvas|Konva|Stage/i.test(src);
  const hasZoomControls = /zoomIn|zoomOut|resetZoom|ZoomIn|ZoomOut|setZoom/i.test(src);
  const missingZoom = isCanvasTool && !hasZoomControls;

  const issues = [];
  if (greenMatches.length) {
    issues.push({ type: 'forbidden_green', count: greenMatches.length, samples: greenMatches.slice(0, 6) });
    summary.greenViolations += greenMatches.length;
  }
  if (neonMatches.length) {
    issues.push({ type: 'neon_gradient', count: neonMatches.length, samples: neonMatches.slice(0, 3) });
    summary.neonGradientViolations += neonMatches.length;
  }
  if (emojiMatches.length) {
    issues.push({ type: 'emoji_button', count: emojiMatches.length, samples: emojiMatches.slice(0, 3) });
    summary.emojiButtonViolations += emojiMatches.length;
  }
  if (objectUrlLeakRisk) {
    issues.push({ type: 'object_url_leak_risk' });
    summary.objectUrlLeakRisks++;
  }
  if (missingZoom) {
    issues.push({ type: 'missing_zoom_controls' });
    summary.missingZoomControls++;
  }

  summary.byCategory[category] = summary.byCategory[category] || { files: 0, issues: 0 };
  summary.byCategory[category].files++;
  if (issues.length) {
    summary.filesWithIssues++;
    summary.byCategory[category].issues++;
    results.push({ file: rel, category, issues });
  }
}

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, JSON.stringify({ generatedAt: new Date().toISOString(), summary, results }, null, 2));

console.log('=== Static UI/UX & Anti-AI-Slop Audit ===');
console.log(JSON.stringify(summary, null, 2));
