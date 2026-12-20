import {
  bestCommandIndex,
  buildPaletteCommands,
  commandIdForHref,
  filterCommands,
  scoreCommand
} from '@/lib/interactions/commands';
import type { SiteView } from '@/types/view';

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
        { label: 'Resume', href: '/resume' },
        { label: 'Blog', href: '/blog' }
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
  const commands = buildPaletteCommands(views);

  it('lists every navigation page once, then a switch to each view', () => {
    expect(commands.map((command) => `${command.group}:${command.id}`)).toEqual([
      'pages:projects',
      'pages:resume',
      'pages:blog',
      'pages:research-projects',
      'views:view-work',
      'views:view-research'
    ]);
    expect(commands.find((command) => command.id === 'projects')).toMatchObject({
      label: 'Projects',
      href: '/projects',
      hint: '/projects'
    });
    expect(commands.find((command) => command.id === 'resume')).toMatchObject({
      label: 'Resume',
      description: 'Resume in the Work view.'
    });
    expect(commands.find((command) => command.id === 'view-research')).toMatchObject({
      label: 'Research view',
      href: '/research',
      hint: 'git checkout research'
    });
  });

  it('marks external navigation and shows its host as the hint', () => {
    const [external] = buildPaletteCommands([
      {
        id: 'work',
        label: 'Work',
        description: 'Work.',
        home: '/',
        navigation: [{ label: 'Docs', href: 'https://example.com/docs' }]
      }
    ]);
    expect(external).toMatchObject({ external: true, hint: 'example.com' });
  });

  it('derives stable command ids from destinations', () => {
    expect(commandIdForHref('/')).toBe('home');
    expect(commandIdForHref('/research/projects')).toBe('research-projects');
    expect(commandIdForHref('/blog?tag=hpc')).toBe('blog');
  });

  it('ranks label prefixes above label matches above description matches', () => {
    expect(scoreCommand('Research projects', 'repositories', 'res')).toBe(0);
    expect(scoreCommand('Research projects', '', 'proj')).toBe(1);
    expect(scoreCommand('CV', 'resume pdf', 'resu')).toBe(2);
    expect(scoreCommand('CV', 'resume pdf', 'xyz')).toBeNull();
    expect(scoreCommand('CV', 'anything', '  ')).toBe(0);
  });

  it('matches short queries only at word starts outside the label', () => {
    expect(scoreCommand('About', 'Career path and life', 'ar')).toBeNull();
    expect(scoreCommand('About', 'Career path and life', 'li')).toBe(2);
    expect(scoreCommand('About', 'Career path and life', 'reer')).toBe(2);
  });

  it('filters case- and accent-insensitively and picks the best match', () => {
    expect(filterCommands(commands, 'BLÖG').map((command) => command.id)).toEqual(['blog']);
    expect(commands[bestCommandIndex(commands, 'research')]?.id).toBe('research-projects');
    expect(commands[bestCommandIndex(commands, 'checkout work')]?.id).toBe('view-work');
    expect(bestCommandIndex(commands, 'nothing matches this')).toBe(-1);
  });
});
