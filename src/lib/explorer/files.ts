/**
 * Contents of the explorer's virtual repository files, as syntax-tokenized source lines. The
 * explorer previews them the way Yazi previews text: line numbers and highlighting.
 */
import type { Repository } from '../../types/repository';

type FileSource = Pick<
  Repository,
  | 'title'
  | 'description'
  | 'githubUrl'
  | 'demoUrl'
  | 'name'
  | 'owner'
  | 'accountLabel'
  | 'category'
  | 'language'
  | 'license'
  | 'defaultBranch'
  | 'archived'
  | 'fork'
  | 'stars'
  | 'forks'
  | 'createdAt'
  | 'updatedAt'
  | 'pushedAt'
  | 'topics'
  | 'tags'
>;
import { getRepositoryCategoryLabel } from '../github/labels';

export type TokenKind =
  | 'plain'
  | 'heading'
  | 'marker'
  | 'section'
  | 'key'
  | 'string'
  | 'number'
  | 'boolean'
  | 'date'
  | 'punctuation'
  | 'link'
  | 'comment';

export interface Token {
  text: string;
  kind: TokenKind;
}

export type SourceLine = Token[];

const t = (text: string, kind: TokenKind = 'plain'): Token => ({ text, kind });

/**
 * Removes GitHub emoji shortcodes such as `:hammer_and_pick:`, which only GitHub renders.
 * Literal emoji stay.
 */
export const cleanDescription = (description: string | null): string =>
  (description ?? '')
    .replace(/(^|\s):[a-z0-9_+-]+:(?=\s|$)/gi, '$1')
    .replace(/\s+/g, ' ')
    .trim();

export const repositoryTopics = (repository: Pick<Repository, 'tags' | 'topics'>): string[] => [
  ...new Set([...repository.tags, ...repository.topics].filter(Boolean))
];

const isoDate = (value: string | null): string => (value ? value.slice(0, 10) : '');

const punctuation = (text: string): Token => t(text, 'punctuation');
const marker = (text: string): Token => t(text, 'marker');
const heading = (level: string, text: string): SourceLine => [
  marker(`${level} `),
  t(text, 'heading')
];
const section = (name: string): SourceLine => [
  punctuation('['),
  t(name, 'section'),
  punctuation(']')
];
const listLink = (label: string, url: string): SourceLine => [
  marker('- '),
  punctuation('['),
  t(label),
  punctuation(']('),
  t(url, 'link'),
  punctuation(')')
];

/** `README.md`: title, description, topics, and links, as Markdown source. */
export const readmeLines = (repository: FileSource): SourceLine[] => {
  const description =
    cleanDescription(repository.description) || 'Repository description is not available yet.';
  const topics = repositoryTopics(repository);
  const lines: SourceLine[] = [heading('#', repository.title), [], [t(description)]];
  if (topics.length > 0) {
    lines.push([], heading('##', 'Topics'), [], ...topics.map((topic) => [marker('- '), t(topic)]));
  }
  lines.push([], heading('##', 'Links'), [], listLink('GitHub', repository.githubUrl));
  if (repository.demoUrl) lines.push(listLink('Demo', repository.demoUrl));
  return lines;
};

const pair = (key: string, value: Token): SourceLine => [t(key, 'key'), punctuation(' = '), value];
const str = (value: string | null): Token => t(JSON.stringify(value ?? ''), 'string');
const literal = (value: boolean | number): Token =>
  t(String(value), typeof value === 'number' ? 'number' : 'boolean');

/** `repo.toml`: the repository's synchronized metadata, as TOML. */
export const repoTomlLines = (repository: FileSource): SourceLine[] => {
  const topics = repositoryTopics(repository);
  const lines: SourceLine[] = [
    section('repository'),
    pair('name', str(repository.name)),
    pair('owner', str(repository.owner)),
    pair('account', str(repository.accountLabel)),
    pair('category', str(getRepositoryCategoryLabel(repository.category))),
    pair('language', str(repository.language)),
    pair('license', str(repository.license)),
    pair('branch', str(repository.defaultBranch)),
    pair('archived', literal(repository.archived)),
    pair('fork', literal(repository.fork)),
    [],
    section('stats'),
    pair('stars', literal(repository.stars)),
    pair('forks', literal(repository.forks)),
    pair('created', t(isoDate(repository.createdAt), 'date')),
    pair('updated', t(isoDate(repository.pushedAt ?? repository.updatedAt), 'date'))
  ];
  if (topics.length > 0) {
    lines.push(
      [],
      [
        t('topics', 'key'),
        punctuation(' = ['),
        ...topics.flatMap((topic, index) =>
          index > 0 ? [punctuation(', '), str(topic)] : [str(topic)]
        ),
        punctuation(']')
      ]
    );
  }
  return lines;
};

/** A `.url` shortcut file, in the Internet Shortcut format. */
export const urlFileLines = (url: string): SourceLine[] => [
  section('InternetShortcut'),
  [t('URL', 'key'), punctuation('='), t(url, 'link')]
];
