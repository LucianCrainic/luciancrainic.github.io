export type CommandAction = 'toggle-theme' | 'run-diagnostics' | 'toggle-lab-mode';

export interface NavigationItem {
  label: string;
  href: string;
}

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
  navigation: NavigationItem[];
  social: CommandSocialLinks;
}

const navigationDefaults = [
  {
    id: 'home',
    navigationLabel: 'home',
    label: 'Go to Home',
    description: 'Return to the portfolio overview.',
    href: '/',
    keywords: ['start', 'landing']
  },
  {
    id: 'projects',
    navigationLabel: 'projects',
    label: 'Open Projects',
    description: 'Browse synchronized repositories and selected work.',
    href: '/projects',
    keywords: ['repositories', 'github', 'work']
  },
  {
    id: 'blog',
    navigationLabel: 'blog',
    label: 'Open Blog',
    description: 'Read technical articles and working notes.',
    href: '/blog',
    keywords: ['writing', 'articles', 'notes']
  },
  {
    id: 'about',
    navigationLabel: 'about',
    label: 'Open About',
    description: 'Read about experience, education, and interests.',
    href: '/about',
    keywords: ['profile', 'experience', 'education']
  },
  {
    id: 'cv',
    navigationLabel: 'cv',
    label: 'Open CV',
    description: 'View or download the current curriculum vitae.',
    href: '/cv',
    keywords: ['resume', 'curriculum vitae']
  }
] as const;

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

export function buildPaletteCommands({
  navigation,
  social
}: BuildCommandsOptions): PaletteCommand[] {
  const navigationByLabel = new Map(
    navigation.map((item) => [item.label.toLocaleLowerCase(), item.href])
  );

  const commands: PaletteCommand[] = navigationDefaults.map((item) => ({
    id: item.id,
    kind: 'link',
    label: item.label,
    description: item.description,
    href: navigationByLabel.get(item.navigationLabel) ?? item.href,
    keywords: [...item.keywords]
  }));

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
      href: '/about#research-focus',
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
