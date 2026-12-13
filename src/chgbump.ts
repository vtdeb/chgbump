import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { renderUnreleased } from './commits.ts';
import type { CommitRecord } from './commits.ts';

export type CliOptions = {
  changelogPath: string;
  since: string;
  dryRun: boolean;
  help: boolean;
};

const USAGE = `Usage: chgbump CHANGELOG.md --since v1.2.0 [--dry-run]

Reads newline-delimited JSON commit records from stdin. Each record needs a
conventional commit title and may include a sha.`;

export function usage(): string {
  return USAGE;
}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { changelogPath: '', since: '', dryRun: false, help: false };
  const positional: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--since') {
      const value = argv[index + 1];
      if (!value) throw new Error('--since needs a tag');
      options.since = value;
      index += 1;
    } else if (arg.startsWith('--since=')) {
      options.since = arg.slice('--since='.length);
    } else if (arg.startsWith('-')) {
      throw new Error(`unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  if (!options.help) {
    if (positional.length !== 1) throw new Error('expected CHANGELOG.md');
    if (!options.since) throw new Error('--since is required');
    options.changelogPath = positional[0];
  }
  return options;
}

export function parseJsonl(text: string): CommitRecord[] {
  const records: CommitRecord[] = [];
  const lines = text.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (!line) continue;
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      throw new Error(`line ${index + 1}: invalid JSON`);
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`line ${index + 1}: expected object`);
    }
    const record = value as Record<string, unknown>;
    if (typeof record.title !== 'string' || record.title.trim() === '') {
      throw new Error(`line ${index + 1}: title is required`);
    }
    if (record.sha !== undefined && typeof record.sha !== 'string') {
      throw new Error(`line ${index + 1}: sha must be a string`);
    }
    records.push({
      title: record.title.trim(),
      ...(typeof record.sha === 'string' ? { sha: record.sha } : {}),
    });
  }
  return records;
}

export function findSinceLine(lines: string[], since: string): number {
  const index = lines.findIndex((line) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('## ')) return false;
    const heading = trimmed.slice(3).trim();
    return heading === since || heading.startsWith(`[${since}]`) || heading.startsWith(`${since} `);
  });
  if (index === -1) throw new Error(`changelog has no heading for ${since}`);
  return index;
}

export function upsertUnreleased(markdown: string, since: string, section: string): string {
  const lines = markdown.replaceAll('\r\n', '\n').split('\n');
  const sinceIndex = findSinceLine(lines, since);
  const unreleasedStart = lines.findIndex((line) => {
    const trimmed = line.trim();
    return trimmed === '## [Unreleased]' || trimmed === '## Unreleased';
  });
  let insertionIndex = sinceIndex;
  if (unreleasedStart !== -1 && unreleasedStart < sinceIndex) {
    let end = unreleasedStart + 1;
    while (end < lines.length && !lines[end].trim().startsWith('## ')) end += 1;
    const removed = end - unreleasedStart;
    lines.splice(unreleasedStart, removed);
    insertionIndex = sinceIndex - removed;
  }
  lines.splice(insertionIndex, 0, ...section.trimEnd().split('\n'), '');
  const output = lines.join('\n').trimEnd();
  return `${output}\n`;
}

export async function run(options: CliOptions, input: string): Promise<{ output: string; changed: boolean }> {
  const current = await readFile(options.changelogPath, 'utf8');
  const records = parseJsonl(input);
  const section = renderUnreleased(records, options.since);
  const output = upsertUnreleased(current, options.since, section);
  const changed = output !== current;
  if (changed && !options.dryRun) await writeFile(options.changelogPath, output, 'utf8');
  return { output, changed };
}

async function readStdin(): Promise<string> {
  let data = '';
  for await (const chunk of process.stdin) data += chunk;
  return data;
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  try {
    const options = parseArgs(argv);
    if (options.help) {
      console.log(usage());
      return 0;
    }
    const input = await readStdin();
    const result = await run(options, input);
    if (options.dryRun) {
      process.stdout.write(result.output);
    } else {
      console.error(result.changed ? `updated ${options.changelogPath}` : `no changes for ${options.changelogPath}`);
    }
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((code) => {
    process.exitCode = code;
  });
}
