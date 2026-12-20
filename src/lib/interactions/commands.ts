import type { SiteView } from '../../types/view';

export type CommandGroup = 'pages' | 'views';

export interface PaletteCommand {
  id: string;
  group: CommandGroup;
  label: string;
  description: string;
  href: string;
  /** Right-aligned terminal hint: the path, or the `git checkout` that switches view. */
  hint: string;
  keywords: string[];
  external?: boolean;
}

export const COMMAND_GROUP_LABELS: Readonly<Record<CommandGroup, string>> = {
  pages: 'Pages',
  views: 'Views'
};

interface DestinationCopy {
  label: string;
  description: string;
  keywords: string[];
}

/** Friendlier copy for the destinations the site ships with, keyed by path. */
const destinationCopy: Readonly<Record<string, DestinationCopy>> = {
  '/about': {
    label: 'About',
    description: 'Career path, toolbox, and life beyond work.',
    keywords: ['profile', 'experience', 'skills']
  },
  '/projects': {
    label: 'Projects',
    description: 'Professional repositories and test tooling.',
    keywords: ['repositories', 'github', 'work', 'code']
  },
  '/cv': {
    label: 'CV',
    description: 'View or download the curriculum vitae.',
    keywords: ['resume', 'curriculum vitae', 'pdf']
  },
  '/research/projects': {
    label: 'Research projects',
    description: 'University, research, and side-project repositories.',
    keywords: ['repositories', 'github', 'academic', 'coursework']
  },
  '/blog': {
    label: 'Blog',
    description: 'Technical articles and working notes.',
    keywords: ['writing', 'articles', 'notes', 'posts']
  }
};

/** Turns a path into a stable command id: `/` is `home`, `/research/projects` is `research-projects`. */
export const commandIdForHref = (href: string): string =>
  href
    .replace(/^https?:\/\//, '')
    .split(/[?#]/, 1)[0]!
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLocaleLowerCase() || 'home';

export function normalizeCommandQuery(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase();
}

const words = (value: string): string[] => value.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * Ranks a command for a query: 0 when its label starts with the query, 1 when the label contains
 * it, 2 when a word of its description, hint, or keywords starts with it (or, for queries of three
 * or more characters, the text contains it), and null when it does not match. Lower is better; an
 * empty query matches everything at 0. Word starts keep a two-letter query from matching the
 * middle of every description.
 */
export function scoreCommand(label: string, searchText: string, query: string): number | null {
  const normalizedQuery = normalizeCommandQuery(query);
  if (!normalizedQuery) return 0;
  const normalizedLabel = normalizeCommandQuery(label);
  if (normalizedLabel.startsWith(normalizedQuery)) return 0;
  if (normalizedLabel.includes(normalizedQuery)) return 1;
  const normalizedText = normalizeCommandQuery(searchText);
  if (normalizedQuery.length >= 3 && normalizedText.includes(normalizedQuery)) return 2;
  return words(normalizedText).some((word) => word.startsWith(normalizedQuery)) ? 2 : null;
}

export const commandSearchText = (command: PaletteCommand): string =>
  [command.label, command.description, command.hint, ...command.keywords].join(' ');

/** The index of the best match in `commands`, keeping list order between equal scores. */
export function bestCommandIndex(commands: readonly PaletteCommand[], query: string): number {
  let best = -1;
  let bestScore = Number.POSITIVE_INFINITY;
  commands.forEach((command, index) => {
    const score = scoreCommand(command.label, commandSearchText(command), query);
    if (score !== null && score < bestScore) {
      best = index;
      bestScore = score;
    }
  });
  return best;
}

export function filterCommands(
  commands: readonly PaletteCommand[],
  query: string
): PaletteCommand[] {
  return commands.filter(
    (command) => scoreCommand(command.label, commandSearchText(command), query) !== null
  );
}

/** Every page in either view's navigation, once, followed by a switch to each view's home. */
export function buildPaletteCommands(views: readonly SiteView[]): PaletteCommand[] {
  const commands: PaletteCommand[] = [];
  const seen = new Set<string>();

  for (const view of views) {
    for (const item of view.navigation) {
      // A view's home is reached through its view switch, below.
      if (item.href === view.home || seen.has(item.href)) continue;
      seen.add(item.href);
      const copy = destinationCopy[item.href];
      const external = !item.href.startsWith('/');
      commands.push({
        id: commandIdForHref(item.href),
        group: 'pages',
        label: copy?.label ?? item.label,
        description: copy?.description ?? `${item.label} in the ${view.label} view.`,
        href: item.href,
        hint: external ? new URL(item.href).hostname : item.href,
        keywords: [view.id, item.label.toLocaleLowerCase(), ...(copy?.keywords ?? [])],
        ...(external ? { external } : {})
      });
    }
  }

  for (const view of views) {
    commands.push({
      id: `view-${view.id}`,
      group: 'views',
      label: `${view.label} view`,
      description: view.description,
      href: view.home,
      hint: `git checkout ${view.id}`,
      keywords: ['view', 'switch', 'branch', 'home', view.id]
    });
  }

  return commands;
}
