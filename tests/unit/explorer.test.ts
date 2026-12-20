import { describe, expect, it } from 'vitest';

import { cleanDescription, readmeLines, repoTomlLines, urlFileLines } from '@/lib/explorer/files';
import {
  isEnterable,
  listEntries,
  nextSortMode,
  parseLocation,
  pathSegments,
  resolveDirectory,
  searchEntries
} from '@/lib/explorer/listing';
import { buildExplorerTree, formatBytes, toExplorerRepository } from '@/lib/explorer/tree';
import type { Repository } from '@/types/repository';

const repository = (values: Partial<Repository> & Pick<Repository, 'name'>): Repository => {
  const { name, ...overrides } = values;
  return {
    id: name.length,
    name,
    fullName: `example/${name}`,
    owner: 'example',
    ownerType: 'user',
    accountLogin: 'example',
    accountLabel: 'Personal',
    title: name,
    description: `About ${name}`,
    githubUrl: `https://github.com/example/${name}`,
    demoUrl: null,
    language: 'Python',
    topics: [],
    tags: [],
    stars: 0,
    forks: 0,
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-02T00:00:00Z',
    pushedAt: '2025-01-02T00:00:00Z',
    archived: false,
    fork: false,
    license: 'MIT',
    defaultBranch: 'main',
    visibility: 'public',
    sizeKb: 64,
    category: 'personal-projects',
    featured: false,
    featuredOrder: null,
    icon: null,
    accent: null,
    image: null,
    imageAlt: null,
    hidden: false,
    ...overrides
  };
};

const repositories: Repository[] = [
  repository({
    name: 'robotrun',
    title: 'RobotRun',
    category: 'testing-automation',
    language: 'Rust',
    featured: true,
    featuredOrder: 1,
    topics: ['robotframework'],
    demoUrl: 'https://example.com/robotrun',
    pushedAt: '2025-03-01T00:00:00Z'
  }),
  repository({
    name: 'alpha',
    category: 'testing-automation',
    stars: 9,
    pushedAt: '2025-02-01T00:00:00Z'
  }),
  repository({
    name: 'zeta',
    category: 'testing-automation',
    stars: 2,
    pushedAt: '2025-04-01T00:00:00Z'
  }),
  repository({
    name: 'jarvis',
    category: 'archived-coursework',
    archived: true,
    description: 'Selenium helper'
  })
];

const tree = buildExplorerTree(repositories, '~/work');
const visible = { sort: 'natural', showHidden: false } as const;

describe('explorer tree', () => {
  it('turns categories into folders and starts in the featured symlinks', () => {
    expect(tree.root).toBe('~/work');
    expect(tree.entries['']?.children).toEqual([
      'featured',
      'archived-coursework',
      'testing-automation'
    ]);
    expect(tree.initial).toBe('featured/robotrun');

    const link = tree.entries['featured/robotrun'];
    expect(link).toMatchObject({
      kind: 'symlink',
      mode: 'lrwxrwxrwx',
      target: 'testing-automation/robotrun'
    });
  });

  it('gives each repository its virtual files, with a demo link only when configured', () => {
    expect(tree.entries['testing-automation/robotrun']?.children).toEqual([
      'testing-automation/robotrun/README.md',
      'testing-automation/robotrun/repo.toml',
      'testing-automation/robotrun/github.url',
      'testing-automation/robotrun/demo.url'
    ]);
    expect(tree.entries['testing-automation/alpha']?.children).not.toContain(
      'testing-automation/alpha/demo.url'
    );
    expect(tree.entries['testing-automation/robotrun/github.url']).toMatchObject({
      kind: 'link',
      target: 'https://github.com/example/robotrun'
    });
  });

  it('hides archived repositories and folders holding only archived work', () => {
    expect(tree.entries['archived-coursework/jarvis']).toMatchObject({
      hidden: true,
      mode: 'dr-xr-xr-x',
      icon: 'folder-archive'
    });
    expect(tree.entries['archived-coursework']?.hidden).toBe(true);
    expect(listEntries(tree, '', visible).map((entry) => entry.id)).not.toContain(
      'archived-coursework'
    );
    expect(
      listEntries(tree, '', { ...visible, showHidden: true }).map((entry) => entry.id)
    ).toContain('archived-coursework');
  });

  it('builds the same tree from the compact records the page embeds', () => {
    const compact = repositories.map(toExplorerRepository);
    expect(Object.keys(compact[0]!)).not.toContain('imageAlt');
    expect(buildExplorerTree(JSON.parse(JSON.stringify(compact)), '~/work')).toEqual(tree);
  });

  it('formats sizes like ls -h', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(64 * 1024 * 1024)).toBe('64 MB');
  });
});

describe('explorer listing', () => {
  const names = (sort: 'natural' | 'modified' | 'alphabetical' | 'stars') =>
    listEntries(tree, 'testing-automation', { sort, showHidden: false }).map((entry) => entry.name);

  it('sorts featured first naturally, then by update, name, or stars', () => {
    expect(names('natural')).toEqual(['robotrun', 'zeta', 'alpha']);
    expect(names('modified')).toEqual(['zeta', 'robotrun', 'alpha']);
    expect(names('alphabetical')).toEqual(['alpha', 'robotrun', 'zeta']);
    expect(names('stars')).toEqual(['alpha', 'zeta', 'robotrun']);
  });

  it('keeps the featured folder first and file order fixed', () => {
    expect(
      listEntries(tree, '', { sort: 'stars', showHidden: true }).map((entry) => entry.name)
    ).toEqual(['archived-coursework', 'featured', 'testing-automation']);
    expect(listEntries(tree, '', { sort: 'alphabetical', showHidden: true })[0]?.name).toBe(
      'featured'
    );
    expect(
      listEntries(tree, 'testing-automation/robotrun', {
        sort: 'alphabetical',
        showHidden: false
      }).map((entry) => entry.name)
    ).toEqual(['README.md', 'repo.toml', 'github.url', 'demo.url']);
  });

  it('cycles sort modes', () => {
    expect(nextSortMode('natural')).toBe('modified');
    expect(nextSortMode('stars')).toBe('natural');
  });

  it('follows symlinks into their target', () => {
    expect(isEnterable(tree.entries['featured/robotrun'])).toBe(true);
    expect(isEnterable(tree.entries['testing-automation/robotrun/README.md'])).toBe(false);
    expect(resolveDirectory(tree, 'featured/robotrun')).toBe('testing-automation/robotrun');
    expect(listEntries(tree, 'featured/robotrun', visible)).toHaveLength(4);
  });

  it('searches canonical repositories by every term, respecting hidden entries', () => {
    expect(searchEntries(tree, 'robot rust', visible).map((entry) => entry.id)).toEqual([
      'testing-automation/robotrun'
    ]);
    expect(searchEntries(tree, 'selenium', visible)).toEqual([]);
    expect(
      searchEntries(tree, 'SELENIUM', { ...visible, showHidden: true }).map((entry) => entry.id)
    ).toEqual(['archived-coursework/jarvis']);
    expect(searchEntries(tree, '   ', visible)).toEqual([]);
  });

  it('reads locations and path segments', () => {
    expect(parseLocation(tree, 'testing-automation/alpha/')).toEqual({
      directory: 'testing-automation',
      hovered: 'testing-automation/alpha'
    });
    expect(parseLocation(tree, 'missing/path')).toBeUndefined();
    expect(parseLocation(tree, null)).toBeUndefined();
    expect(pathSegments(tree, 'testing-automation/robotrun').map((s) => s.name)).toEqual([
      '~/work',
      'testing-automation',
      'robotrun'
    ]);
  });
});

describe('explorer files', () => {
  const text = (lines: ReturnType<typeof readmeLines>) =>
    lines.map((line) => line.map((token) => token.text).join('')).join('\n');

  it('writes a README with title, description, topics, and links', () => {
    const readme = text(readmeLines(repositories[0]!));
    expect(readme).toContain('# RobotRun');
    expect(readme).toContain('- robotframework');
    expect(readme).toContain('- [Demo](https://example.com/robotrun)');
  });

  it('writes repo.toml metadata and .url shortcuts', () => {
    const toml = text(repoTomlLines(repositories[1]!));
    expect(toml).toContain('[repository]');
    expect(toml).toContain('stars = 9');
    expect(toml).toContain('updated = 2025-02-01');
    expect(text(urlFileLines('https://example.com'))).toBe(
      '[InternetShortcut]\nURL=https://example.com'
    );
  });

  it('drops GitHub emoji shortcodes but keeps literal emoji', () => {
    expect(cleanDescription(':hammer_and_pick: A static portfolio')).toBe('A static portfolio');
    expect(cleanDescription('🤖 TUI explorer')).toBe('🤖 TUI explorer');
    expect(cleanDescription('Runs at 10:30: daily')).toBe('Runs at 10:30: daily');
    expect(cleanDescription(null)).toBe('');
  });
});
