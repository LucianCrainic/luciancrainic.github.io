import {
  buildPaletteCommands,
  commandIdForHref,
  filterCommands,
  matchesCommandQuery
} from '@/lib/interactions/commands';
import type { SiteView } from '@/types/view';
import {
  advanceKonamiSequence,
  isKonamiSequenceComplete,
  KONAMI_SEQUENCE
} from '@/lib/interactions/konami';
import { parseLabModeValue, serializeLabModeValue } from '@/lib/interactions/lab-mode';

describe('command palette commands', () => {
  const views: SiteView[] = [
    {
      id: 'work',
      label: 'Work',
      description: 'Professional work.',
      home: '/',
      navigation: [
        { label: 'Home', href: '/' },
        { label: 'Projects', href: '/projects' },
        { label: 'Resume', href: '/resume' }
      ]
    },
    {
      id: 'research',
      label: 'Research',
      description: 'Studies and research.',
      home: '/research',
      navigation: [
        { label: 'Overview', href: '/research' },
        { label: 'Projects', href: '/research/projects' },
        { label: 'Blog', href: '/blog' }
      ]
    }
  ];
  const commands = buildPaletteCommands({
    views,
    social: {
      github: 'https://github.com/LucianCrainic',
      linkedin: 'https://www.linkedin.com/in/lucian-dorin-crainic'
    }
  });

  it('uses configured view navigation and social destinations', () => {
    expect(commands.find((command) => command.id === 'view-work')).toMatchObject({
      kind: 'link',
      label: 'Switch to Work view',
      href: '/'
    });
    expect(commands.find((command) => command.id === 'view-research')).toMatchObject({
      kind: 'link',
      label: 'Switch to Research view',
      href: '/research'
    });
    expect(commands.find((command) => command.id === 'projects')).toMatchObject({
      kind: 'link',
      label: 'Open Projects',
      href: '/projects'
    });
    expect(commands.find((command) => command.id === 'research-projects')).toMatchObject({
      kind: 'link',
      label: 'Open Research projects',
      href: '/research/projects'
    });
    expect(commands.find((command) => command.id === 'resume')).toMatchObject({
      kind: 'link',
      label: 'Open Resume',
      description: 'Open Resume in the Work view.',
      href: '/resume'
    });
    expect(commands.filter((command) => command.id === 'home')).toHaveLength(0);
    expect(commands.find((command) => command.id === 'github')).toMatchObject({
      kind: 'link',
      href: 'https://github.com/LucianCrainic',
      external: true
    });
    expect(commands.find((command) => command.id === 'linkedin')).toMatchObject({
      kind: 'link',
      href: 'https://www.linkedin.com/in/lucian-dorin-crainic',
      external: true
    });
  });

  it('derives stable command ids from destinations', () => {
    expect(commandIdForHref('/')).toBe('home');
    expect(commandIdForHref('/research/projects')).toBe('research-projects');
    expect(commandIdForHref('/blog?tag=hpc')).toBe('blog');
  });

  it('points the thesis command at the research view', () => {
    expect(commands.find((command) => command.id === 'thesis')).toMatchObject({
      href: '/research#current-research'
    });
  });

  it('includes every required utility command', () => {
    expect(commands.map((command) => command.id)).toEqual(
      expect.arrayContaining(['theme', 'thesis', 'robot-framework', 'diagnostics', 'lab-mode'])
    );
  });

  it('filters case-insensitively across labels, descriptions, and keywords', () => {
    expect(filterCommands(commands, 'ROBOT').map((command) => command.id)).toEqual([
      'robot-framework'
    ]);
    expect(filterCommands(commands, 'high performance').map((command) => command.id)).toContain(
      'thesis'
    );
    expect(matchesCommandQuery(commands[0]!, '')).toBe(true);
  });

  it('omits unconfigured optional social commands', () => {
    const withoutSocial = buildPaletteCommands({
      views: [],
      social: {}
    });

    expect(withoutSocial.some((command) => command.id === 'github')).toBe(false);
    expect(withoutSocial.some((command) => command.id === 'linkedin')).toBe(false);
  });
});

describe('Konami sequence matching', () => {
  it('recognizes the complete sequence with case-insensitive letter keys', () => {
    let index = 0;
    for (const key of [...KONAMI_SEQUENCE.slice(0, -2), 'B', 'A']) {
      index = advanceKonamiSequence(index, key);
    }

    expect(isKonamiSequenceComplete(index)).toBe(true);
  });

  it('resets after a mismatch and preserves an overlapping first key', () => {
    expect(advanceKonamiSequence(1, 'x')).toBe(0);
    expect(advanceKonamiSequence(1, 'ArrowUp')).toBe(2);
    expect(advanceKonamiSequence(Number.NaN, 'ArrowUp')).toBe(1);
  });
});

describe('Lab Mode session value', () => {
  it('uses only the explicit session marker', () => {
    expect(parseLabModeValue('1')).toBe(true);
    expect(parseLabModeValue('true')).toBe(false);
    expect(parseLabModeValue(null)).toBe(false);
    expect(serializeLabModeValue(true)).toBe('1');
    expect(serializeLabModeValue(false)).toBeNull();
  });
});
