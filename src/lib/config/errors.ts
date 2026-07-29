export interface ConfigIssue {
  readonly path: readonly PropertyKey[];
  readonly message: string;
}

const renderPath = (path: readonly PropertyKey[]): string =>
  path.length === 0
    ? '<root>'
    : path
        .map((part) =>
          typeof part === 'symbol' ? (part.description ?? part.toString()) : String(part)
        )
        .join('.');

export const formatConfigIssues = (issues: readonly ConfigIssue[]): string =>
  issues.map((issue) => `  - ${renderPath(issue.path)}: ${issue.message}`).join('\n');

export class SiteConfigError extends Error {
  readonly source: string;
  readonly issues: readonly ConfigIssue[];

  constructor(
    source: string,
    message: string,
    issues: readonly ConfigIssue[] = [],
    cause?: unknown
  ) {
    const details = issues.length > 0 ? `\n${formatConfigIssues(issues)}` : '';
    super(`${message} (${source})${details}`, { cause });
    this.name = 'SiteConfigError';
    this.source = source;
    this.issues = issues;
  }
}
