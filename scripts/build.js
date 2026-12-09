'use strict';

// content/의 Markdown을 레이아웃에 끼워 dist/의 HTML로 만든다.
// 사용: node scripts/build.js   (주소 시작 경로는 SITE_BASE로 바꾼다. 기본 /claude-study-log/)

const fs = require('fs');
const path = require('path');
const { toHtml, parseFrontMatter } = require('./markdown');

const DEFAULT_BASE = '/claude-study-log/';

// 레이아웃이 {{base}}를 그대로 이어 붙이므로 base는 항상 /로 시작하고 /로 끝나야 한다.
function normalizeBase(base) {
  let b = String(base == null ? '' : base).trim().replace(/\\/g, '/');
  b = b.replace(/^\/+|\/+$/g, '');
  return b === '' ? '/' : '/' + b + '/';
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// 치환 문자열의 $ 패턴이 해석되지 않도록 split/join을 쓴다.
function renderPage(layout, { title, content, base }) {
  return layout
    .split('{{title}}').join(escapeHtml(title))
    .split('{{base}}').join(base)
    .split('{{content}}').join(content);
}

function writeFile(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
}

// YYYY-MM-DD이면서 실제 있는 날짜인지 확인한다.
function isValidDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function readPosts(postsDir) {
  if (!fs.existsSync(postsDir)) return [];
  return fs.readdirSync(postsDir)
    .filter((name) => name.endsWith('.md'))
    .map((name) => {
      const slug = name.slice(0, -3);
      const { data, body } = parseFrontMatter(fs.readFileSync(path.join(postsDir, name), 'utf8'));
      if (!isValidDate(data.date)) {
        throw new Error('글 머리말의 date가 YYYY-MM-DD 형식의 실제 날짜가 아닙니다: ' + name + ' (date: "' + (data.date === undefined ? '' : data.date) + '")');
      }
      return {
        slug,
        title: data.title || slug,
        date: data.date,
        summary: data.summary || '',
        body,
      };
    })
    // 날짜 최신순, 같으면 파일명순
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug.localeCompare(b.slug)));
}

function build({ root, outDir, base } = {}) {
  const rootDir = path.resolve(root || path.join(__dirname, '..'));
  const out = path.resolve(outDir || path.join(rootDir, 'dist'));
  const b = normalizeBase(base === undefined ? DEFAULT_BASE : base);

  const layout = fs.readFileSync(path.join(rootDir, 'src', 'templates', 'layout.html'), 'utf8');
  const css = path.join(rootDir, 'src', 'assets', 'style.css');

  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });

  // 홈
  const home = parseFrontMatter(fs.readFileSync(path.join(rootDir, 'content', 'home.md'), 'utf8'));
  const homeHtml = toHtml(home.body);
  const homeTitle = home.data.title || (homeHtml.match(/<h1>(.*?)<\/h1>/) || [])[1] || 'Claude 공부 기록';
  writeFile(
    path.join(out, 'index.html'),
    renderPage(layout, { title: homeTitle.replace(/<[^>]*>/g, ''), content: homeHtml, base: b })
  );

  // 글
  const posts = readPosts(path.join(rootDir, 'content', 'posts'));
  for (const post of posts) {
    const bodyHtml = toHtml(post.body);
    // 본문에 이미 h1이 있으면 중복을 피한다.
    const head = '<h1>' + escapeHtml(post.title) + '</h1>' +
      (post.date ? '\n<p class="post-date"><time datetime="' + escapeHtml(post.date) + '">' + escapeHtml(post.date) + '</time></p>' : '');
    const content = /<h1>/.test(bodyHtml)
      ? bodyHtml.replace('</h1>', '</h1>' + (post.date ? '\n<p class="post-date"><time datetime="' + escapeHtml(post.date) + '">' + escapeHtml(post.date) + '</time></p>' : ''))
      : head + '\n' + bodyHtml;
    writeFile(
      path.join(out, 'posts', post.slug, 'index.html'),
      renderPage(layout, { title: post.title, content, base: b })
    );
  }

  // 글 목록
  const items = posts.map((post) =>
    '<li>\n' +
    '  <h2><a href="' + b + 'posts/' + encodeURIComponent(post.slug) + '/">' + escapeHtml(post.title) + '</a></h2>\n' +
    (post.date ? '  <p class="post-date"><time datetime="' + escapeHtml(post.date) + '">' + escapeHtml(post.date) + '</time></p>\n' : '') +
    (post.summary ? '  <p>' + escapeHtml(post.summary) + '</p>\n' : '') +
    '</li>'
  );
  const listHtml = '<h1>글 목록</h1>\n' +
    (items.length ? '<ul class="post-list">\n' + items.join('\n') + '\n</ul>' : '<p>아직 글이 없습니다.</p>');
  writeFile(
    path.join(out, 'posts', 'index.html'),
    renderPage(layout, { title: '글 목록', content: listHtml, base: b })
  );

  // 스타일
  fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
  fs.copyFileSync(css, path.join(out, 'assets', 'style.css'));

  return { outDir: out, base: b, posts: posts.map((p) => p.slug) };
}

if (require.main === module) {
  const result = build({ base: process.env.SITE_BASE === undefined ? DEFAULT_BASE : process.env.SITE_BASE });
  console.log('빌드 완료: ' + result.outDir + ' (base ' + result.base + ', 글 ' + result.posts.length + '개)');
}

module.exports = { build, normalizeBase };
