'use strict';
// git이 추적하는 파일에 PC 개인 경로나 연락처가 들어가면 실패한다.
// 이 파일의 패턴은 조각으로 만들어 자기 자신 본문과 맞지 않게 하고, 검사 대상에서도 뺀다.

const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const selfRel = 'tests/privacy.test.js';

// 허용하는 이메일 도메인(하위 도메인 포함)과 개별 주소
const allowedDomains = ['users.noreply.github.com', 'example.com'];
const allowedAddresses = ['noreply@anthropic.com'];
// 문서의 자리표시자로 쓰는 홈 폴더 이름
const placeholderNames = ['user', 'username', 'name', 'me', 'you', 'runner', 'example', 'your-name'];

const patterns = {
  // 드라이브 문자 + Users 폴더 + 이름
  'windows-user-path': /[A-Za-z]:[\\/]Users[\\/][^\\/\s"'`<>*?|]+/gi,
  // macOS/Linux 홈 경로 (Windows 경로의 일부는 제외)
  'unix-home-path': new RegExp(
    '(?<![\\w.:-])/(?:home|Users)/([A-Za-z0-9._-]+)(?=[/\\s"\'`)\\]]|$)',
    'g'
  ),
  // 로컬 파트 + @ + 점으로 구분된 도메인 + 글자로 된 TLD
  email: /[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}(?![A-Za-z0-9-])/g,
  // 한국 전화번호: 010-1234-5678, 02-123-4567, +82-10-1234-5678
  phone: new RegExp(
    '(?<![\\d.+-])(?:\\+82[- ]?(?:10|[1-9]\\d?)|0(?:10|1[16-9]|2|[3-6][1-5]))[-.]\\d{3,4}[-.]\\d{4}(?![\\d-])',
    'g'
  ),
};

function isAllowed(kind, match) {
  if (kind === 'unix-home-path') {
    return placeholderNames.includes(match[1].toLowerCase());
  }
  if (kind === 'email') {
    const addr = match[0].toLowerCase();
    if (allowedAddresses.includes(addr)) return true;
    const domain = addr.slice(addr.indexOf('@') + 1);
    return allowedDomains.some((d) => domain === d || domain.endsWith('.' + d));
  }
  return false;
}

function findHits(rel, text) {
  const hits = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const [kind, re] of Object.entries(patterns)) {
      for (const m of line.matchAll(re)) {
        if (!isAllowed(kind, m)) hits.push(`${rel}:${i + 1}: ${kind}`);
      }
    }
  });
  return hits;
}

function trackedFiles() {
  const out = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' });
  return out.split('\0').filter(Boolean);
}

test('추적 파일에 개인 경로나 연락처가 없다', () => {
  const hits = [];
  for (const rel of trackedFiles()) {
    if (rel === selfRel) continue;
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
    const buf = fs.readFileSync(abs);
    if (buf.includes(0)) continue; // 바이너리
    hits.push(...findHits(rel, buf.toString('utf8')));
  }
  assert.deepStrictEqual(hits, [], `개인 정보로 보이는 내용이 있다:\n${hits.join('\n')}`);
});

test('검사 패턴 자체 확인', () => {
  const kinds = (s) => findHits('x', s).map((h) => h.split(': ')[1]);
  const drive = 'C' + ':' + '\\' + 'Users' + '\\' + 'someone' + '\\docs';
  assert.deepStrictEqual(kinds(drive), ['windows-user-path']);
  assert.deepStrictEqual(kinds('d:/users/someone/x'), ['windows-user-path']);
  assert.deepStrictEqual(kinds('cd /home/someone/work'), ['unix-home-path']);
  assert.deepStrictEqual(kinds('open /Users/someone/'), ['unix-home-path']);
  assert.deepStrictEqual(kinds('/home/user/x /Users/ only'), []);
  assert.deepStrictEqual(kinds('someone@corp.co.kr'), ['email']);
  assert.deepStrictEqual(kinds('1234+me@users.noreply.github.com'), []);
  assert.deepStrictEqual(kinds('a@example.com, noreply@anthropic.com'), []);
  assert.deepStrictEqual(kinds('@media (x) { } @import "a"; @scope/pkg'), []);
  assert.deepStrictEqual(
    kinds('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/a.css'),
    []
  );
  assert.deepStrictEqual(kinds('010-1234-5678'), ['phone']);
  assert.deepStrictEqual(kinds('call 02-123-4567.'), ['phone']);
  assert.deepStrictEqual(kinds('+82-10-1234-5678'), ['phone']);
  assert.deepStrictEqual(kinds('2026-12-09 v1.3.9 #0a1b2c 4.5:1'), []);
});
