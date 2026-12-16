# chgbump

A small experiment in keeping changelogs boring. The tool reads newline-delimited
JSON commit records, keeps conventional titles, and writes a grouped Unreleased
section into an existing Markdown changelog.

## Input

- One JSON object per line, streamed from stdin.
- Required field: `title` (a conventional commit title).
- Optional field: `sha`; the first seven characters are shown in entries.
- Blank lines are ignored; malformed lines fail with the line number.

## Behaviour

- Recognises `type(scope)!: subject` titles.
- Breaking changes go to `Breaking`; `feat` to `Features`; `fix` to `Fixes`.
- Other known types map to Performance, Refactoring, Documentation, Tests, Chores.
- Unknown or non-conventional titles are skipped rather than guessed.
- An existing `## [Unreleased]` block is replaced, not duplicated.
- `--since` must match a `## v1.2.0` or `## [v1.2.0]` heading.
- `--dry-run` prints the result and leaves the file untouched.

## Usage

```sh
printf '%s\n' '{"title":"feat: stream jsonl records"}' \
  | node --experimental-strip-types src/chgbump.ts CHANGELOG.md --since v1.2.0
```

The changelog keeps its release history. Only the Unreleased block is inserted
above the selected version heading.

## Caveats

- The JSONL input must already contain conventional titles.
- The Markdown parser is intentionally line-based; unusual heading styles may fail.
- No merge, revert, or issue-link enrichment is attempted.
- Output is deterministic for a given input order.

## Tests

```sh
npm test
```

The tests cover title parsing, grouping, JSONL errors, argument parsing, and
replacement of an existing Unreleased block.
