/**
 * The repository explorer's file system: a small, Yazi-style tree built at build time from the
 * synchronized repositories of one site view.
 *
 * `~/<view>` is the root. Its directories are the repository categories, plus a `featured/`
 * directory whose entries are symlinks to the featured repositories. Each repository is a
 * directory holding a few virtual files (`README.md`, `repo.toml`, and `.url` shortcuts) that the
 * explorer previews. Archived repositories are the tree's hidden entries.
 *
 * The page embeds only the compact repository records (`toExplorerRepository`); the build and
 * the browser both derive the same tree from them, so the tree never ships twice.
 */
import type { Repository } from '../../types/repository';
import { getRepositoryCategoryLabel } from '../github/labels';
import { getLanguageColor } from '../github/language-colors';
import { readmeLines, repoTomlLines, urlFileLines, type SourceLine } from './files';

export type ExplorerEntryKind = 'directory' | 'repository' | 'symlink' | 'file' | 'link';

export type ExplorerIcon =
  | 'folder'
  | 'folder-featured'
  | 'folder-git'
  | 'folder-archive'
  | 'folder-symlink'
  | 'markdown'
  | 'toml'
  | 'link';

export interface ExplorerEntry {
  /** Path from the root, without a leading slash. The root itself is `''`. */
  id: string;
  name: string;
  kind: ExplorerEntryKind;
  icon: ExplorerIcon;
  parent: string | null;
  /** Child ids in natural order; empty for files, links, and symlinks. */
  children: string[];
  /** Archived repositories, links to them, and directories holding only hidden entries. */
  hidden: boolean;
  /** Unix-style permissions shown in the status bar. */
  mode: string;
  /** Human-readable size shown in the status bar. */
  size: string;
  /** Repository the entry belongs to, by `owner/name`. */
  repository?: string;
  /** For a symlink, the id it points at. For a link, the URL it opens. */
  target?: string;
  /** For a repository or its symlink, the key of its pre-rendered summary. */
  preview?: string;
  /** Sort and row data for repositories and their symlinks. */
  language?: string | null;
  languageColor?: string;
  stars?: number;
  updated?: number;
  featuredOrder?: number;
  /** Lower-cased text searched by `/`. */
  search?: string;
}

export interface ExplorerTree {
  /** Display name of the root, such as `~/work`. */
  root: string;
  entries: Record<string, ExplorerEntry>;
  /** The entry hovered when the explorer opens. */
  initial: string;
}

/** The repository fields the explorer reads: everything it shows, sorts, or searches. */
export const EXPLORER_REPOSITORY_FIELDS = [
  'name',
  'fullName',
  'owner',
  'accountLabel',
  'title',
  'description',
  'githubUrl',
  'demoUrl',
  'language',
  'topics',
  'tags',
  'stars',
  'forks',
  'createdAt',
  'updatedAt',
  'pushedAt',
  'archived',
  'fork',
  'license',
  'defaultBranch',
  'sizeKb',
  'category',
  'featured',
  'featuredOrder'
] as const satisfies ReadonlyArray<keyof Repository>;

export type ExplorerRepository = Pick<Repository, (typeof EXPLORER_REPOSITORY_FIELDS)[number]>;

/** Keeps only the fields the explorer needs, for embedding in the page. */
export const toExplorerRepository = (repository: ExplorerRepository): ExplorerRepository =>
  Object.fromEntries(
    EXPLORER_REPOSITORY_FIELDS.map((field) => [field, repository[field]])
  ) as ExplorerRepository;

export const FEATURED_DIRECTORY = 'featured';

export const REPOSITORY_FILES = ['README.md', 'repo.toml', 'github.url', 'demo.url'] as const;
export type RepositoryFileName = (typeof REPOSITORY_FILES)[number];

const MODE_DIRECTORY = 'drwxr-xr-x';
const MODE_READ_ONLY_DIRECTORY = 'dr-xr-xr-x';
const MODE_SYMLINK = 'lrwxrwxrwx';
const MODE_FILE = '-rw-r--r--';

const UNITS = ['B', 'KB', 'MB', 'GB'] as const;

/** Formats a byte count the way `ls -h` would, such as `4.2 MB`. */
export const formatBytes = (bytes: number): string => {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const rounded = unit === 0 || value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded} ${UNITS[unit]}`;
};

const itemCount = (count: number): string => `${count} ${count === 1 ? 'item' : 'items'}`;

const linesSize = (lines: readonly SourceLine[]): string =>
  formatBytes(
    lines.reduce(
      (total, line) => total + new TextEncoder().encode(line.map((t) => t.text).join('')).length,
      0
    ) + lines.length
  );

/** Directory name for a repository: its GitHub name, which is unique within one account. */
const repositoryDirectoryName = (
  repository: ExplorerRepository,
  taken: ReadonlySet<string>
): string =>
  taken.has(repository.name) ? `${repository.name}@${repository.owner}` : repository.name;

const searchText = (repository: ExplorerRepository): string =>
  [
    repository.title,
    repository.name,
    repository.fullName,
    repository.description,
    repository.language,
    getRepositoryCategoryLabel(repository.category),
    ...repository.tags,
    ...repository.topics
  ]
    .filter(Boolean)
    .join(' ')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase();

/** Key of the pre-rendered repository summary the explorer previews. */
export const repositoryPreviewKey = (fullName: string) => `repo:${fullName}`;

/**
 * Builds the explorer tree for one view's repositories, given in the view's configured order
 * (featured first, in featured order).
 */
export const buildExplorerTree = (
  repositories: readonly ExplorerRepository[],
  rootName: string
): ExplorerTree => {
  const entries: Record<string, ExplorerEntry> = {};
  const root: ExplorerEntry = {
    id: '',
    name: rootName,
    kind: 'directory',
    icon: 'folder',
    parent: null,
    children: [],
    hidden: false,
    mode: MODE_DIRECTORY,
    size: '0 B'
  };
  entries[''] = root;

  const featured = repositories.filter((repository) => repository.featured);
  const featuredRank = new Map(
    featured.map((repository, index) => [repository.fullName, repository.featuredOrder ?? index])
  );

  const categoryIds = [...new Set(repositories.map((repository) => repository.category))].sort(
    (left, right) => left.localeCompare(right)
  );
  const canonicalId = new Map<string, string>();

  for (const category of categoryIds) {
    const directory: ExplorerEntry = {
      id: category,
      name: category,
      kind: 'directory',
      icon: 'folder',
      parent: '',
      children: [],
      hidden: false,
      mode: MODE_DIRECTORY,
      size: '0 B'
    };
    entries[category] = directory;
    root.children.push(category);

    const taken = new Set<string>();
    for (const repository of repositories.filter((item) => item.category === category)) {
      const name = repositoryDirectoryName(repository, taken);
      taken.add(name);
      const id = `${category}/${name}`;
      canonicalId.set(repository.fullName, id);

      const files = repositoryFiles(repository, id);
      const entry: ExplorerEntry = {
        id,
        name,
        kind: 'repository',
        icon: repository.archived ? 'folder-archive' : 'folder-git',
        parent: category,
        children: files.map((file) => file.id),
        hidden: repository.archived,
        mode: repository.archived ? MODE_READ_ONLY_DIRECTORY : MODE_DIRECTORY,
        size: formatBytes(repository.sizeKb * 1024),
        repository: repository.fullName,
        preview: repositoryPreviewKey(repository.fullName),
        language: repository.language,
        languageColor: getLanguageColor(repository.language),
        stars: repository.stars,
        updated: new Date(repository.pushedAt ?? repository.updatedAt).getTime(),
        featuredOrder: featuredRank.get(repository.fullName) ?? Number.MAX_SAFE_INTEGER,
        search: searchText(repository)
      };
      entries[id] = entry;
      directory.children.push(id);
      files.forEach((file) => (entries[file.id] = file));
    }

    directory.hidden = directory.children.every((child) => entries[child]?.hidden);
    directory.size = itemCount(directory.children.length);
  }

  if (featured.length > 0) {
    const directory: ExplorerEntry = {
      id: FEATURED_DIRECTORY,
      name: FEATURED_DIRECTORY,
      kind: 'directory',
      icon: 'folder-featured',
      parent: '',
      children: [],
      hidden: false,
      mode: MODE_DIRECTORY,
      size: itemCount(featured.length)
    };
    entries[FEATURED_DIRECTORY] = directory;
    root.children.unshift(FEATURED_DIRECTORY);

    for (const repository of featured) {
      const target = canonicalId.get(repository.fullName);
      const canonical = target ? entries[target] : undefined;
      if (!target || !canonical) continue;
      const id = `${FEATURED_DIRECTORY}/${canonical.name}`;
      entries[id] = {
        ...canonical,
        id,
        kind: 'symlink',
        icon: 'folder-symlink',
        parent: FEATURED_DIRECTORY,
        children: [],
        mode: MODE_SYMLINK,
        size: `${target.length} B`,
        target
      };
      directory.children.push(id);
    }
  }

  root.size = itemCount(root.children.length);
  const start = entries[FEATURED_DIRECTORY] ?? entries[root.children[0] ?? ''];
  const initial = start?.children.find((child) => !entries[child]?.hidden) ?? start?.id ?? '';

  return { root: rootName, entries, initial };
};

/** The virtual files inside one repository directory. */
const repositoryFiles = (repository: ExplorerRepository, parent: string): ExplorerEntry[] => {
  const file = (
    name: RepositoryFileName,
    kind: 'file' | 'link',
    icon: ExplorerIcon,
    size: string,
    target?: string
  ): ExplorerEntry => ({
    id: `${parent}/${name}`,
    name,
    kind,
    icon,
    parent,
    children: [],
    hidden: false,
    mode: MODE_FILE,
    size,
    repository: repository.fullName,
    ...(target ? { target } : {})
  });

  const files = [
    file('README.md', 'file', 'markdown', linesSize(readmeLines(repository))),
    file('repo.toml', 'file', 'toml', linesSize(repoTomlLines(repository))),
    file(
      'github.url',
      'link',
      'link',
      linesSize(urlFileLines(repository.githubUrl)),
      repository.githubUrl
    )
  ];
  if (repository.demoUrl) {
    files.push(
      file(
        'demo.url',
        'link',
        'link',
        linesSize(urlFileLines(repository.demoUrl)),
        repository.demoUrl
      )
    );
  }
  return files;
};
