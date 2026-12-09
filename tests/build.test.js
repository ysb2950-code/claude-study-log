'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { build, normalizeBase } = require('../scripts/build');

const REAL_ROOT = path.join(__dirname, '..');

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'build-test-'));
}

function makeRoot() {
  const root = tmp();
  fs.mkdirSync(path.join(root, 'src', 'templates'), { recursive: true });
  fs.mkdirSync(path.join(root, 'src', 'assets'), { recursive: true });
  fs.mkdirSync(path.join(root, 'content', 'posts'), { recursive: true });
  fs.copyFileSync(path.join(REAL_ROOT, 'src', 'templates', 'layout.html'), path.join(root, 'src', 'templates', 'layout.html'));
  fs.writeFileSync(path.join(root, 'src', 'assets', 'style.css'), 'body{}');
  fs.writeFileSync(path.join(root, 'content', 'home.md'), '# 홈 제목\n\n소개 $& 글');
  fs.writeFileSync(path.join(root, 'content', 'posts', 'old.md'), '---\ntitle: 옛 글 <b>\ndate: 2026-01-01\nsummary: 옛 요약 & 설명\n---\n\n본문 $1');
  fs.writeFileSync(path.join(root, 'content', 'posts', 'new.md'), '---\ntitle: 새 글\ndate: 2026-06-01\nsummary: 새 요약\n---\n\n# 새 글\n\n본문');
  return root;
}

test('normalizeBase는 앞뒤에 /를 붙인다', () => {
  assert.strictEqual(normalizeBase('/claude-study-log'), '/claude-study-log/');
  assert.strictEqual(normalizeBase('claude-study-log/'), '/claude-study-log/');
  assert.strictEqual(normalizeBase('/claude-study-log/'), '/claude-study-log/');
  assert.strictEqual(normalizeBase(''), '/');
  assert.strictEqual(normalizeBase('/'), '/');
  assert.strictEqual(normalizeBase(undefined), '/');
});

test('세 종류 페이지와 스타일을 만든다', () => {
  const root = makeRoot();
  const out = path.join(tmp(), 'dist');
  build({ root, outDir: out, base: '/site' });

  const index = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  assert.match(index, /<h1>홈 제목<\/h1>/);
  assert.ok(index.includes('소개 $&amp; 글') || index.includes('소개 $&'), '$ 패턴이 그대로 남아야 한다');
  assert.ok(index.includes('href="/site/assets/style.css"'));
  assert.ok(!index.includes('{{'));

  assert.ok(fs.existsSync(path.join(out, 'posts', 'index.html')));
  assert.ok(fs.existsSync(path.join(out, 'posts', 'new', 'index.html')));
  assert.ok(fs.existsSync(path.join(out, 'posts', 'old', 'index.html')));
  assert.strictEqual(fs.readFileSync(path.join(out, 'assets', 'style.css'), 'utf8'), 'body{}');

  const post = fs.readFileSync(path.join(out, 'posts', 'old', 'index.html'), 'utf8');
  assert.strictEqual((post.match(/<h1>/g) || []).length, 1);
  assert.ok(post.includes('옛 글 &lt;b&gt;'));
  assert.ok(post.includes('2026-01-01'));
  assert.ok(post.includes('본문 $1'));

  const post2 = fs.readFileSync(path.join(out, 'posts', 'new', 'index.html'), 'utf8');
  assert.strictEqual((post2.match(/<h1>/g) || []).length, 1);
  assert.ok(post2.includes('2026-06-01'));
});

test('글 목록은 최신순이고 제목, 날짜, 요약, 링크가 있다', () => {
  const root = makeRoot();
  const out = path.join(tmp(), 'dist');
  build({ root, outDir: out, base: '/site/' });

  const list = fs.readFileSync(path.join(out, 'posts', 'index.html'), 'utf8');
  assert.strictEqual((list.match(/<h1>/g) || []).length, 1);
  const iNew = list.indexOf('href="/site/posts/new/"');
  const iOld = list.indexOf('href="/site/posts/old/"');
  assert.ok(iNew !== -1 && iOld !== -1);
  assert.ok(iNew < iOld, '최신 글이 먼저');
  assert.ok(list.includes('새 요약'));
  assert.ok(list.includes('옛 요약 &amp; 설명'));
  assert.ok(list.includes('2026-06-01'));
  assert.ok(list.includes('옛 글 &lt;b&gt;'));
});

test('잘못된 date는 파일명과 값이 담긴 오류로 빌드를 실패시킨다', () => {
  for (const value of ['2026-1-5', '2026-02-30', '']) {
    const root = makeRoot();
    fs.writeFileSync(path.join(root, 'content', 'posts', 'bad.md'), '---\ntitle: 나쁜 글\ndate: ' + value + '\nsummary: x\n---\n\n본문');
    assert.throws(
      () => build({ root, outDir: path.join(tmp(), 'dist'), base: '/' }),
      (err) => err.message.includes('bad.md') && err.message.includes('date: "' + value + '"')
    );
  }
});

test('올바른 날짜들은 최신순으로 정렬된다', () => {
  const root = makeRoot();
  fs.writeFileSync(path.join(root, 'content', 'posts', 'a.md'), '---\ntitle: A글\ndate: 2026-01-05\nsummary: a\n---\n\n본문');
  fs.writeFileSync(path.join(root, 'content', 'posts', 'b.md'), '---\ntitle: B글\ndate: 2026-01-10\nsummary: b\n---\n\n본문');
  const out = path.join(tmp(), 'dist');
  build({ root, outDir: out, base: '/' });
  const list = fs.readFileSync(path.join(out, 'posts', 'index.html'), 'utf8');
  assert.ok(list.indexOf('posts/b/') < list.indexOf('posts/a/'));
  assert.ok(list.indexOf('posts/a/') < list.indexOf('posts/old/'));
});

test('빌드는 지정한 outDir만 비우고 다시 만든다', () => {
  const root = makeRoot();
  const out = path.join(tmp(), 'dist');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'stale.txt'), 'x');
  build({ root, outDir: out, base: '/' });
  assert.ok(!fs.existsSync(path.join(out, 'stale.txt')));
  assert.ok(fs.existsSync(path.join(root, 'content', 'home.md')));
});

test('실제 content로 빌드하고 base 기본값은 /claude-study-log/', () => {
  const out = path.join(tmp(), 'dist');
  const r = build({ root: REAL_ROOT, outDir: out });
  assert.strictEqual(r.base, '/claude-study-log/');
  assert.ok(r.posts.length >= 1);
  const list = fs.readFileSync(path.join(out, 'posts', 'index.html'), 'utf8');
  for (const slug of r.posts) {
    assert.ok(list.includes('href="/claude-study-log/posts/' + slug + '/"'));
    assert.ok(fs.existsSync(path.join(out, 'posts', slug, 'index.html')));
  }
});
