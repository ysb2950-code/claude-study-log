'use strict';

// 외부 라이브러리 없이 글 작성에 필요한 Markdown 문법만 HTML로 바꾼다.
// 범위 밖: 표, 각주, 이미지 등 확장 문법.

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(text) {
  return escapeHtml(text).replace(/"/g, '&quot;');
}

// 위험한 URL 방식(javascript: 등)은 막는다.
function isSafeUrl(url) {
  // 공백과 제어 문자를 지워서 "java\tscript:" 같은 우회를 막는다.
  const compact = url.replace(/[\u0000- \u007f-\u009f]/g, '').toLowerCase();
  return !/^(javascript|vbscript|data):/.test(compact);
}

function renderInline(text) {
  const codes = [];
  // 인라인 코드를 먼저 빼 두어 안쪽 문법이 변환되지 않게 한다.
  let s = text.replace(/`([^`\n]+)`/g, (_, code) => {
    codes.push('<code>' + escapeHtml(code) + '</code>');
    return '\u0000' + (codes.length - 1) + '\u0000';
  });
  s = escapeHtml(s);

  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
    // escapeHtml을 이미 거쳤으므로 &amp; 등은 그대로 두고 따옴표만 바꾼다.
    const raw = url.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    if (!isSafeUrl(raw)) return label;
    return '<a href="' + url.replace(/"/g, '&quot;') + '">' + label + '</a>';
  });

  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__(.+?)__/g, '<strong>$1</strong>');
  s = s.replace(/\*(?!\s)(.+?)(?<!\s)\*/g, '<em>$1</em>');
  s = s.replace(/(^|[^\w])_(?!\s)(.+?)(?<!\s)_(?!\w)/g, '$1<em>$2</em>');

  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => codes[Number(i)]);
}

const RE_HEADING = /^(#{1,3})\s+(.*?)\s*#*\s*$/;
const RE_FENCE = /^```(.*)$/;
const RE_QUOTE = /^>\s?(.*)$/;
const RE_UL = /^[-*+]\s+(.*)$/;
const RE_OL = /^\d+[.)]\s+(.*)$/;

function toHtml(markdown) {
  const lines = String(markdown == null ? '' : markdown).replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;

  const isBlockStart = (line) =>
    RE_HEADING.test(line) || RE_FENCE.test(line) || RE_QUOTE.test(line) ||
    RE_UL.test(line) || RE_OL.test(line);

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === '') { i++; continue; }

    const fence = line.match(RE_FENCE);
    if (fence) {
      const lang = fence[1].trim().split(/\s+/)[0];
      const code = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) code.push(lines[i++]);
      i++; // 닫는 펜스 건너뛰기 (없으면 끝까지 코드로 본다)
      const cls = lang ? ' class="language-' + escapeAttr(lang) + '"' : '';
      out.push('<pre><code' + cls + '>' + escapeHtml(code.join('\n')) + '</code></pre>');
      continue;
    }

    const heading = line.match(RE_HEADING);
    if (heading) {
      const level = heading[1].length;
      out.push('<h' + level + '>' + renderInline(heading[2]) + '</h' + level + '>');
      i++;
      continue;
    }

    if (RE_QUOTE.test(line)) {
      const inner = [];
      while (i < lines.length && RE_QUOTE.test(lines[i])) inner.push(lines[i++].match(RE_QUOTE)[1]);
      out.push('<blockquote>' + toHtml(inner.join('\n')) + '</blockquote>');
      continue;
    }

    const listRe = RE_UL.test(line) ? RE_UL : RE_OL.test(line) ? RE_OL : null;
    if (listRe) {
      const tag = listRe === RE_UL ? 'ul' : 'ol';
      const items = [];
      while (i < lines.length && listRe.test(lines[i])) items.push(lines[i++].match(listRe)[1]);
      out.push('<' + tag + '>' + items.map((t) => '<li>' + renderInline(t) + '</li>').join('') + '</' + tag + '>');
      continue;
    }

    // 문단: 빈 줄이나 다른 블록이 나올 때까지 모은다.
    const para = [];
    while (i < lines.length && lines[i].trim() !== '' && (para.length === 0 || !isBlockStart(lines[i]))) {
      para.push(lines[i++].trim());
    }
    out.push('<p>' + renderInline(para.join('\n')) + '</p>');
  }

  return out.join('\n');
}

// 글 맨 위 `---` 머리말을 읽는다. 없으면 data는 비고 body는 전체 글이다.
function parseFrontMatter(text) {
  const src = String(text == null ? '' : text).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const m = src.match(/^---[ \t]*\n([\s\S]*?)(?:\n|^)---[ \t]*(?:\n|$)/);
  if (!m) return { data: {}, body: src };

  const data = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*?)\s*$/);
    if (!kv) continue;
    let value = kv[2];
    if (/^(".*"|'.*')$/.test(value) && value.length >= 2) value = value.slice(1, -1);
    data[kv[1]] = value;
  }
  return { data, body: src.slice(m[0].length) };
}

module.exports = { toHtml, parseFrontMatter };
