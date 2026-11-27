import { test } from 'node:test';
import assert from 'node:assert/strict';
import { githubFilePath, extensionFor, defaultFileName } from './lib/githubPath';

test('folder and file name join into a repo path, nested folders allowed', () => {
  assert.equal(githubFilePath('dp/1d', '70-climbing-stairs.py'), 'dp/1d/70-climbing-stairs.py');
  assert.equal(githubFilePath('  /Two Pointers/ ', 'a.py'), 'Two Pointers/a.py');
  assert.equal(githubFilePath('', 'a.py'), 'a.py');
  assert.equal(githubFilePath('dp\\2d', 'a.py'), 'dp/2d/a.py');
});

test('paths that could escape the folder or break a clone are refused', () => {
  for (const [folder, file] of [['../x', 'a.py'], ['a/../b', 'a.py'], ['.git/hooks', 'a.py'], ['a', 'x/y.py'], ['a', ''], ['a', '..'], ['a:b', 'c.py'], ['a', 'c?.py'], ['a\u0000', 'b.py']]) {
    assert.throws(() => githubFilePath(folder, file), Error, `${folder} + ${file}`);
  }
});

test('file extension follows the language, then the code', () => {
  assert.equal(extensionFor('python3', ''), 'py');
  assert.equal(extensionFor('cpp', ''), 'cpp');
  assert.equal(extensionFor('golang', ''), 'go');
  assert.equal(extensionFor('typescript', ''), 'ts');
  assert.equal(extensionFor(null, 'def f():\n  pass'), 'py');
  assert.equal(extensionFor(null, 'nothing recognisable'), 'txt');
});

test('default file name is "<number>-<title>.<ext>"', () => {
  assert.equal(defaultFileName(70, 'Climbing Stairs!', 'py'), '70-climbing-stairs.py');
  assert.equal(defaultFileName(null, 'Two Sum', 'java'), 'two-sum.java');
});
