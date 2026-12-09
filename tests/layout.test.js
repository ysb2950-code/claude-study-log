const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'src', 'templates', 'layout.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src', 'assets', 'style.css'), 'utf8');

function tokens(block) {
  const out = {};
  for (const m of block.matchAll(/--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2];
  return out;
}

function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const darkStart = css.indexOf('prefers-color-scheme: dark');
const lightTokens = tokens(css.slice(0, darkStart));
const darkTokens = tokens(css.slice(darkStart, css.indexOf('@media', darkStart + 10)));

test('template has three placeholders', () => {
  for (const k of ['{{title}}', '{{content}}', '{{base}}']) {
    assert.ok(html.includes(k), `missing ${k}`);
  }
});

test('template has lang, viewport, header links, main, footer', () => {
  assert.match(html, /<html lang="ko">/);
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  assert.match(html, /<header[\s\S]*href="\{\{base\}\}"[\s\S]*<\/header>/);
  assert.match(html, /<header[\s\S]*href="\{\{base\}\}posts\/"[\s\S]*<\/header>/);
  assert.match(html, /<main[\s\S]*\{\{content\}\}[\s\S]*<\/main>/);
  assert.match(html, /<footer/);
});

test('css has Korean typography rules', () => {
  assert.match(css, /word-break:\s*keep-all/);
  assert.match(css, /Pretendard/);
  assert.match(css, /--measure:\s*70ch/);
  const lh = css.match(/line-height:\s*([\d.]+)\s*;/g).map((s) => parseFloat(s.match(/[\d.]+/)[0]));
  assert.ok(lh.includes(1.75) && lh.every((v) => v >= 1.3));
  assert.ok(parseFloat(css.match(/body\s*\{[^}]*line-height:\s*([\d.]+)/)[1]) >= 1.7);
});

test('css has dark mode media query and reduced motion', () => {
  assert.match(css, /@media \(prefers-color-scheme: dark\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /:focus-visible/);
});

test('text contrast is at least 4.5:1 in light and dark', () => {
  for (const [name, t] of [['light', lightTokens], ['dark', darkTokens]]) {
    for (const fg of ['text', 'text-muted', 'link']) {
      for (const bg of ['bg', 'surface']) {
        const r = ratio(t[fg], t[bg]);
        assert.ok(r >= 4.5, `${name} ${fg} on ${bg} = ${r.toFixed(2)}`);
      }
    }
  }
});

test('dark background is darker than dark text', () => {
  assert.ok(luminance(darkTokens.bg) < 0.1);
  assert.ok(luminance(darkTokens.text) > 0.5);
});
