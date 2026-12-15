import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupCommits, parseCommitTitle, renderUnreleased } from '../src/commits.ts';
import { parseArgs, parseJsonl, upsertUnreleased } from '../src/chgbump.ts';

test('parses scoped and breaking titles', () => {
  const parsed = parseCommitTitle('feat(api)!: drop legacy route');
  assert.ok(parsed);
  assert.equal(parsed.type, 'feat');
  assert.equal(parsed.scope, 'api');
  assert.equal(parsed.subject, 'drop legacy route');
  assert.equal(parsed.breaking, true);
});

test('rejects titles without a conventional prefix', () => {
  assert.equal(parseCommitTitle('update stuff'), null);
});

test('groups known types and keeps unknown conventional types', () => {
  const parsed = [
    parseCommitTitle('feat(cli): add dry run'),
    parseCommitTitle('fix: quote scope'),
    parseCommitTitle('build: refresh cache'),
  ].filter((item) => item !== null);
  const groups = groupCommits(parsed);
  assert.equal(groups.get('Features')?.length, 1);
  assert.equal(groups.get('Fixes')?.length, 1);
  assert.equal(groups.get('Other')?.length, 1);
});

test('renders sections in a stable order', () => {
  const output = renderUnreleased(
    [
      { title: 'fix: avoid duplicate heading', sha: 'abcdef123' },
      { title: 'feat: stream jsonl records' },
      { title: 'plain note' },
    ],
    'v1.2.0',
  );
  assert.ok(output.includes('## [Unreleased]'));
  assert.ok(output.includes('### Features'));
  assert.ok(output.includes('### Fixes'));
  assert.ok(output.includes('abcdef1'));
  assert.equal(output.includes('plain note'), false);
});

test('replaces an existing unreleased block', () => {
  const markdown = [
    '# Changelog',
    '',
    '## [Unreleased]',
    '',
    '- old entry',
    '',
    '## [v1.2.0] - 2024-04-01',
    '',
    '- shipped',
    '',
  ].join('\n');
  const output = upsertUnreleased(markdown, 'v1.2.0', '## [Unreleased]\n\n- fresh entry');
  assert.equal(output.split('## [Unreleased]').length - 1, 1);
  assert.ok(output.includes('fresh entry'));
  assert.equal(output.includes('old entry'), false);
});

test('parses jsonl and reports line numbers', () => {
  assert.deepEqual(parseJsonl('{"title":"feat: one"}\n\n{"title":"fix: two","sha":"abc"}'), [
    { title: 'feat: one' },
    { title: 'fix: two', sha: 'abc' },
  ]);
  assert.throws(() => parseJsonl('{"title":"feat: one"}\nnot-json'), /line 2: invalid JSON/);
  assert.throws(() => parseJsonl('{"sha":"abc"}'), /line 1: title is required/);
});

test('requires a changelog path and since tag', () => {
  assert.deepEqual(parseArgs(['CHANGELOG.md', '--since', 'v1.2.0']), {
    changelogPath: 'CHANGELOG.md',
    since: 'v1.2.0',
    dryRun: false,
    help: false,
  });
  assert.throws(() => parseArgs(['CHANGELOG.md']), /--since is required/);
  assert.throws(() => parseArgs(['--since', 'v1.2.0']), /expected CHANGELOG.md/);
});
