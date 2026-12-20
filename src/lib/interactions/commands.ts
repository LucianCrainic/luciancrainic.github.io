import type { SiteView } from '../../types/view';

export type CommandAction = 'toggle-theme' | 'run-diagnostics' | 'toggle-lab-mode';

export interface CommandSocialLinks {
  github?: string;
  linkedin?: string;
}

interface BaseCommand {
  id: string;
  label: string;
  description: string;
  keywords: string[];
}

export interface LinkCommand extends BaseCommand {
  kind: 'link';
  href: string;
  external?: boolean;
}

export interface ActionCommand extends BaseCommand {
  kind: 'action';
  action: CommandAction;
}

export type PaletteCommand = LinkCommand | ActionCommand;

interface BuildCommandsOptions {
  views: readonly SiteView[];
  social: CommandSocialLinks;
}

interface DestinationCopy {
  label: string;
  description: string;
  keywords: string[];
}

/** Friendlier copy for the destinations the site ships with, keyed by path. */
const destinationCopy: Readonly<Record<string, DestinationCopy>> = {
  '/': {
    label: 'Go to Home',
    description: 'Return to the professional overview.',
    keywords: ['home', 'start', 'landing']
  },
  '/projects': {
    label: 'Open Projects',
    description: 'Browse professional repositories and test tooling.',
    keywords: ['repositories', 'github', 'work']
  },
  '/about': {
    label: 'Open About',
    description: 'Read about experience, skills, and open-source work.',
    keywords: ['profile', 'experience', 'skills']
  },
  '/cv': {
    label: 'Open CV',
    description: 'View or download the current curriculum vitae.',
    keywords: ['resume', 'curriculum vitae']
  },
  '/research': {
    label: 'Open Research overview',
    description: 'See university studies, HPC research, and side projects.',
    keywords: ['university', 'education', 'msc', 'bsc', 'studies']
  },
  '/research/projects': {
    label: 'Open Research projects',
    description: 'Browse university, research, and side-project repositories.',
    keywords: ['repositories', 'github', 'academic', 'coursework']
  },
  '/blog': {
    label: 'Open Blog',
    description: 'Read technical articles and working notes.',
    keywords: ['writing', 'articles', 'notes']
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

export function matchesCommandQuery(command: PaletteCommand, query: string): boolean {
  const normalizedQuery = normalizeCommandQuery(query);
  if (!normalizedQuery) return true;

  return normalizeCommandQuery(
    [command.label, command.description, ...command.keywords].join(' ')
  ).includes(normalizedQuery);
}

export function filterCommands(
  commands: readonly PaletteCommand[],
  query: string
): PaletteCommand[] {
  return commands.filter((command) => matchesCommandQuery(command, query));
}

export function buildPaletteCommands({ views, social }: BuildCommandsOptions): PaletteCommand[] {
  const commands: PaletteCommand[] = [];

  for (const view of views) {
    for (const item of view.navigation) {
      if (item.href === view.home) continue;
      const copy = destinationCopy[item.href];
      const external = !item.href.startsWith('/');
      commands.push({
        id: commandIdForHref(item.href),
        kind: 'link',
        label: copy?.label ?? `Open ${item.label}`,
        description: copy?.description ?? `Open ${item.label} in the ${view.label} view.`,
        href: item.href,
        keywords: [view.id, item.label.toLocaleLowerCase(), ...(copy?.keywords ?? [])],
        ...(external ? { external } : {})
      });
    }
  }

  // View switches follow the page links so a page name stays the first match for its query.
  for (const view of views) {
    commands.push({
      id: `view-${view.id}`,
      kind: 'link',
      label: `Switch to ${view.label} view`,
      description: view.description,
      href: view.home,
      keywords: ['view', 'mode', view.id, ...(destinationCopy[view.home]?.keywords ?? [])]
    });
  }

  if (social.github) {
    commands.push({
      id: 'github',
      kind: 'link',
      label: 'Open GitHub',
      description: 'Visit Lucian’s public GitHub profile.',
      href: social.github,
      external: true,
      keywords: ['source', 'repositories', 'code']
    });
  }

  if (social.linkedin) {
    commands.push({
      id: 'linkedin',
      kind: 'link',
      label: 'Open LinkedIn',
      description: 'Visit Lucian’s professional profile.',
      href: social.linkedin,
      external: true,
      keywords: ['professional', 'network', 'profile']
    });
  }

  commands.push(
    {
      id: 'theme',
      kind: 'action',
      action: 'toggle-theme',
      label: 'Toggle theme',
      description: 'Switch between the resolved light and dark themes.',
      keywords: ['appearance', 'light', 'dark', 'color']
    },
    {
      id: 'thesis',
      kind: 'link',
      label: 'Show MSc thesis',
      description: 'Jump to the current research focus.',
      href: '/research#current-research',
      keywords: ['hpc', 'high performance', 'llm', 'cpu', 'hbm', 'research']
    },
    {
      id: 'robot-framework',
      kind: 'link',
      label: 'Show Robot Framework work',
      description: 'Filter projects to Robot Framework repositories.',
      href: '/projects?q=Robot%20Framework',
      keywords: ['testing', 'automation', 'open source']
    },
    {
      id: 'diagnostics',
      kind: 'action',
      action: 'run-diagnostics',
      label: 'Run diagnostics',
      description: 'Run a simulated portfolio verification sequence.',
      keywords: ['test', 'hpc', 'scheduler', 'easter egg']
    },
    {
      id: 'lab-mode',
      kind: 'action',
      action: 'toggle-lab-mode',
      label: 'Toggle Lab Mode',
      description: 'Enable or disable the session-only technical overlay.',
      keywords: ['experiment', 'topology', 'easter egg']
    }
  );

  return commands;
}
