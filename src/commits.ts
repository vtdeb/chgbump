export type CommitRecord = {
  title: string;
  sha?: string;
};

export type ParsedCommit = {
  type: string;
  scope: string | null;
  subject: string;
  breaking: boolean;
  raw: string;
};

const TITLE_PATTERN = /^([a-z][a-z0-9-]*)(?:\(([^)]+)\))?(!)?:\s+(.+)$/i;

export function parseCommitTitle(title: string): ParsedCommit | null {
  const line = title.trim();
  const match = TITLE_PATTERN.exec(line);
  if (!match) return null;
  return {
    type: match[1].toLowerCase(),
    scope: match[2] ? match[2].trim() : null,
    subject: match[4].trim(),
    breaking: Boolean(match[3]),
    raw: line,
  };
}

export const SECTION_ORDER = [
  'Breaking',
  'Features',
  'Fixes',
  'Performance',
  'Refactoring',
  'Documentation',
  'Tests',
  'Chores',
  'Other',
] as const;

const SECTION_BY_TYPE: Record<string, string> = {
  feat: 'Features',
  fix: 'Fixes',
  perf: 'Performance',
  refactor: 'Refactoring',
  docs: 'Documentation',
  test: 'Tests',
  chore: 'Chores',
};

export function sectionFor(commit: ParsedCommit): string {
  if (commit.breaking) return 'Breaking';
  return SECTION_BY_TYPE[commit.type] ?? 'Other';
}

export function groupCommits(commits: ParsedCommit[]): Map<string, ParsedCommit[]> {
  const groups = new Map<string, ParsedCommit[]>();
  for (const commit of commits) {
    const heading = sectionFor(commit);
    const bucket = groups.get(heading) ?? [];
    bucket.push(commit);
    groups.set(heading, bucket);
  }
  return groups;
}

export function formatEntry(commit: ParsedCommit, sha?: string): string {
  const scope = commit.scope ? `**${commit.scope}:** ` : '';
  const suffix = sha ? ` (${sha.slice(0, 7)})` : '';
  return `- ${scope}${commit.subject}${suffix}`;
}

export function renderUnreleased(records: CommitRecord[], since: string): string {
  const parsed = records
    .map((record) => ({ commit: parseCommitTitle(record.title), sha: record.sha }))
    .filter((entry): entry is { commit: ParsedCommit; sha: string | undefined } => entry.commit !== null);
  const groups = groupCommits(parsed.map((entry) => entry.commit));
  const lines = ['## [Unreleased]', '', `Changes since ${since}.`, ''];
  if (groups.size === 0) {
    lines.push('No conventional commits found.', '');
    return lines.join('\n');
  }
  for (const heading of SECTION_ORDER) {
    const entries = groups.get(heading);
    if (!entries || entries.length === 0) continue;
    lines.push(`### ${heading}`, '');
    for (const commit of entries) {
      const sha = parsed.find((entry) => entry.commit === commit)?.sha;
      lines.push(formatEntry(commit, sha));
    }
    lines.push('');
  }
  return lines.join('\n');
}
