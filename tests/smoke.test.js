const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('README.md exists', () => {
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'README.md')));
});
