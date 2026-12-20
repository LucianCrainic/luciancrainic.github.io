/**
 * Pure listing rules for the repository explorer: what a directory shows, in which order, what
 * a search finds, and how the explorer's location reads from and writes to the URL. The
 * browser script and the unit tests share these functions.
 */
import type { ExplorerEntry, ExplorerTree } from './tree';

export const SORT_MODES = ['natural', 'modified', 'alphabetical', 'stars'] as const;
export type SortMode = (typeof SORT_MODES)[number];

export const isSortMode = (value: string | null | undefined): value is SortMode =>
  SORT_MODES.includes(value as SortMode);

/** The sort mode `,` switches to next. */
export const nextSortMode = (mode: SortMode): SortMode =>
  SORT_MODES[(SORT_MODES.indexOf(mode) + 1) % SORT_MODES.length] ?? 'natural';

export interface ListOptions {
  sort: SortMode;
  showHidden: boolean;
}

const isFolderLike = (entry: ExplorerEntry): boolean =>
  entry.kind === 'directory' || entry.kind === 'repository' || entry.kind === 'symlink';

const byName = (left: ExplorerEntry, right: ExplorerEntry): number =>
  left.name.localeCompare(right.name, 'en', { sensitivity: 'base', numeric: true });

const comparators: Record<SortMode, (left: ExplorerEntry, right: ExplorerEntry) => number> = {
  natural: (left, right) =>
    (left.featuredOrder ?? Number.MAX_SAFE_INTEGER) -
      (right.featuredOrder ?? Number.MAX_SAFE_INTEGER) ||
    (right.updated ?? 0) - (left.updated ?? 0) ||
    byName(left, right),
  modified: (left, right) => (right.updated ?? 0) - (left.updated ?? 0) || byName(left, right),
  alphabetical: byName,
  stars: (left, right) => (right.stars ?? 0) - (left.stars ?? 0) || byName(left, right)
};

/**
 * Orders entries: directories before repositories, repositories before files. The root's
 * `featured/` directory stays first, and a repository's files keep their fixed order.
 */
export const sortEntries = (entries: readonly ExplorerEntry[], sort: SortMode): ExplorerEntry[] => {
  if (entries.some((entry) => !isFolderLike(entry))) return [...entries];
  const directories = entries.filter((entry) => entry.kind === 'directory');
  const repositories = entries.filter((entry) => entry.kind !== 'directory');
  const sortedDirectories =
    sort === 'alphabetical' || sort === 'natural'
      ? // A directory order a person reads: featured first, then by name.
        [...directories].sort(
          (left, right) =>
            Number(right.icon === 'folder-featured') - Number(left.icon === 'folder-featured') ||
            byName(left, right)
        )
      : [...directories].sort(byName);
  return [...sortedDirectories, ...[...repositories].sort(comparators[sort])];
};

/**
 * The entries a directory lists. A symlink lists its target's children, as `cd` would after
 * following it.
 */
export const listEntries = (
  tree: ExplorerTree,
  id: string,
  options: ListOptions
): ExplorerEntry[] => {
  const entry = tree.entries[id];
  if (!entry) return [];
  const source = entry.kind === 'symlink' && entry.target ? tree.entries[entry.target] : entry;
  const children = (source?.children ?? [])
    .map((child) => tree.entries[child])
    .filter((child): child is ExplorerEntry => Boolean(child))
    .filter((child) => options.showHidden || !child.hidden);
  return sortEntries(children, options.sort);
};

export const normalizeQuery = (value: string): string =>
  value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .trim();

/** Repositories whose name, description, language, category, or topics contain every term. */
export const searchEntries = (
  tree: ExplorerTree,
  query: string,
  options: ListOptions
): ExplorerEntry[] => {
  const terms = normalizeQuery(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];
  const matches = Object.values(tree.entries).filter(
    (entry) =>
      entry.kind === 'repository' &&
      (options.showHidden || !entry.hidden) &&
      terms.every((term) => entry.search?.includes(term))
  );
  return sortEntries(matches, options.sort);
};

/** Whether `l` / Enter can move into the entry. */
export const isEnterable = (entry: ExplorerEntry | undefined): boolean =>
  Boolean(entry && isFolderLike(entry));

/** The directory `cd` lands in when entering an entry: a symlink resolves to its target. */
export const resolveDirectory = (tree: ExplorerTree, id: string): string => {
  const entry = tree.entries[id];
  return entry?.kind === 'symlink' && entry.target && tree.entries[entry.target]
    ? entry.target
    : id;
};

/** Path segments from the root to `id`, each with the id it navigates to. */
export const pathSegments = (
  tree: ExplorerTree,
  id: string
): Array<{ id: string; name: string }> => {
  const segments: Array<{ id: string; name: string }> = [];
  let current = tree.entries[id];
  while (current && current.id !== '') {
    segments.unshift({ id: current.id, name: current.name });
    current = current.parent === null ? undefined : tree.entries[current.parent];
  }
  return [{ id: '', name: tree.root }, ...segments];
};

/**
 * Reads a `?path=` value: the hovered entry. Returns the directory to open and the entry to
 * hover in it, or `undefined` when the path names nothing in the tree.
 */
export const parseLocation = (
  tree: ExplorerTree,
  path: string | null
): { directory: string; hovered: string } | undefined => {
  const id = (path ?? '').replace(/^\/+|\/+$/g, '');
  const entry = tree.entries[id];
  if (!id || !entry || entry.parent === null) return undefined;
  return { directory: entry.parent, hovered: entry.id };
};
