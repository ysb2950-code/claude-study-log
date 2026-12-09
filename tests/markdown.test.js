const { test } = require('node:test');
const assert = require('node:assert');
const { toHtml, parseFrontMatter } = require('../scripts/markdown.js');

test('제목 # ~ ###', () => {
  assert.strictEqual(toHtml('# 하나'), '<h1>하나</h1>');
  assert.strictEqual(toHtml('## 둘'), '<h2>둘</h2>');
  assert.strictEqual(toHtml('### 셋'), '<h3>셋</h3>');
});

test('문단은 빈 줄로 나뉜다', () => {
  assert.strictEqual(toHtml('가\n\n나'), '<p>가</p>\n<p>나</p>');
});

test('굵게와 기울임', () => {
  assert.strictEqual(toHtml('**굵게**'), '<p><strong>굵게</strong></p>');
  assert.strictEqual(toHtml('*기울임*'), '<p><em>기울임</em></p>');
  assert.strictEqual(toHtml('_기울임_'), '<p><em>기울임</em></p>');
});

test('링크', () => {
  assert.strictEqual(
    toHtml('[링크](https://example.com)'),
    '<p><a href="https://example.com">링크</a></p>'
  );
});

test('javascript: 링크는 막는다', () => {
  const html = toHtml('[x](javascript:alert(1)) [y](JaVa\tScript:alert(1))');
  assert.ok(!html.includes('<a'));
  assert.ok(!html.includes('href'));
});

test('링크 주소의 따옴표는 이스케이프된다', () => {
  const html = toHtml('[x](https://a.com/"onmouseover=alert(1))');
  assert.ok(html.includes('&quot;'));
  assert.ok(!html.includes('"onmouseover'));
});

test('인라인 코드가 링크 주소로 들어가도 속성이 깨지지 않는다', () => {
  const html = toHtml('[x](`"onmouseover=alert(1)//`)');
  assert.ok(!html.includes('<a'));
  assert.ok(!html.includes('href'));
  assert.ok(!html.includes('<code>"'));
});

test('큰따옴표는 &quot;로 이스케이프된다', () => {
  assert.strictEqual(toHtml('a "b"'), '<p>a &quot;b&quot;</p>');
});

test('링크 주소 안은 강조 문법으로 바뀌지 않고 라벨은 바뀐다', () => {
  assert.strictEqual(
    toHtml('[a](https://example.com/_x_)'),
    '<p><a href="https://example.com/_x_">a</a></p>'
  );
  assert.strictEqual(
    toHtml('[**굵게**](https://example.com/*y*)'),
    '<p><a href="https://example.com/*y*"><strong>굵게</strong></a></p>'
  );
});

test('제목: 긴 공백 입력이 빠르게 끝난다', () => {
  const start = Date.now();
  toHtml('# a' + ' '.repeat(3000) + 'b');
  assert.ok(Date.now() - start < 200);
});

test('제목: 끝의 # 처리', () => {
  assert.strictEqual(toHtml('# C#'), '<h1>C#</h1>');
  assert.strictEqual(toHtml('## 제목 ##'), '<h2>제목</h2>');
});

test('순서 없는 목록', () => {
  assert.strictEqual(toHtml('- 가\n- 나'), '<ul><li>가</li><li>나</li></ul>');
  assert.strictEqual(toHtml('* 가\n* 나'), '<ul><li>가</li><li>나</li></ul>');
});

test('순서 있는 목록', () => {
  assert.strictEqual(toHtml('1. 가\n2. 나'), '<ol><li>가</li><li>나</li></ol>');
});

test('인용', () => {
  assert.strictEqual(toHtml('> 인용문'), '<blockquote><p>인용문</p></blockquote>');
});

test('인라인 코드는 안쪽 문법을 바꾸지 않는다', () => {
  assert.strictEqual(toHtml('`**a** <b>`'), '<p><code>**a** &lt;b&gt;</code></p>');
});

test('코드 블록', () => {
  assert.strictEqual(
    toHtml('```js\nconst a = 1 < 2;\n# 제목 아님\n```'),
    '<pre><code class="language-js">const a = 1 &lt; 2;\n# 제목 아님</code></pre>'
  );
  assert.strictEqual(toHtml('```\nx\n```'), '<pre><code>x</code></pre>');
});

test('HTML 특수 문자는 이스케이프된다', () => {
  assert.strictEqual(toHtml('a < b & c > d'), '<p>a &lt; b &amp; c &gt; d</p>');
  assert.ok(!toHtml('<script>alert(1)</script>').includes('<script>'));
});

test('CRLF 입력', () => {
  assert.strictEqual(toHtml('# 가\r\n\r\n나'), '<h1>가</h1>\n<p>나</p>');
});

test('parseFrontMatter: title, date, summary', () => {
  const { data, body } = parseFrontMatter(
    '---\ntitle: 첫 글\ndate: 2026-12-09\nsummary: "요약: 한 줄"\n---\n# 본문\n'
  );
  assert.deepStrictEqual(data, { title: '첫 글', date: '2026-12-09', summary: '요약: 한 줄' });
  assert.strictEqual(body, '# 본문\n');
});

test('parseFrontMatter: CRLF', () => {
  const { data, body } = parseFrontMatter('---\r\ntitle: 가\r\n---\r\n본문');
  assert.deepStrictEqual(data, { title: '가' });
  assert.strictEqual(body, '본문');
});

test('parseFrontMatter: 머리말이 없으면 전체가 본문', () => {
  const { data, body } = parseFrontMatter('# 제목\n\n글');
  assert.deepStrictEqual(data, {});
  assert.strictEqual(body, '# 제목\n\n글');
});
