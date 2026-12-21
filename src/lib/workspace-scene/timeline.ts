/**
 * DOM-free and three.js-free model for the homepage workspace scene.
 *
 * Everything here is deterministic so the scene can be unit tested, captured as static posters,
 * and frozen at a stable pose when reduced motion is requested.
 */

export const WORKSPACE_LOCATIONS = ['home', 'office'] as const;
export type WorkspaceLocation = (typeof WORKSPACE_LOCATIONS)[number];
export type WorkspaceTheme = 'light' | 'dark';

export interface WorkspaceLocationCopy {
  label: string;
  path: string;
  description: string;
}

export const WORKSPACE_LOCATION_COPY: Record<WorkspaceLocation, WorkspaceLocationCopy> = {
  home: {
    label: 'Home',
    path: '~/home',
    description:
      'Low-poly pixel-art scene of Lucian at a standing desk in his room, writing and running software tests while his two cats keep him company. Every so often he lowers the desk to sit on his chair, then goes to the cat tree to play with both cats using a wand toy.'
  },
  office: {
    label: 'Office',
    path: '~/office',
    description:
      'Low-poly pixel-art scene of Lucian at a standing desk in an open-plan office, writing and running software tests beside a colleague at the next desk and the city outside. Between test runs he works in a small hardware lab against the side wall, powering a radar unit from a bench power supply and feeding it a simulated echo from an RF signal generator until the radar display shows the target and passes, then sits down at the round table to eat lunch.'
  }
};

/** Animation time used for posters, reduced motion, and the first paint. */
export const WORKSPACE_STILL_TIME = 12;

export function parseWorkspaceLocation(value: string | null | undefined): WorkspaceLocation | null {
  return WORKSPACE_LOCATIONS.find((location) => location === value) ?? null;
}

export function otherWorkspaceLocation(location: WorkspaceLocation): WorkspaceLocation {
  return location === 'home' ? 'office' : 'home';
}

/* -------------------------------------------------------------------------------------------- */
/* Terminal commands                                                                             */
/* -------------------------------------------------------------------------------------------- */

/** Context shown in the scene's Starship-style prompt. */
export const WORKSPACE_PROMPT = {
  user: 'lucian',
  python: 'v3.12.7',
  virtualenv: 'robotframework'
} as const;

export type WorkspaceCommandResult =
  | { kind: 'cd'; location: WorkspaceLocation }
  | { kind: 'output'; text: string }
  | { kind: 'clear' }
  | { kind: 'error'; text: string };

export const WORKSPACE_COMMAND_HELP = 'try: cd home · cd office · ls · pwd';

/** Resolves a `cd` target such as `office`, `~/office/`, `..`, `-`, or `~`. */
function resolveCdTarget(
  target: string | undefined,
  current: WorkspaceLocation
): WorkspaceLocation | null {
  // `~` and `..` both lead back to the default room; `cd -` toggles like a real shell.
  if (target === undefined || ['~', '~/', '..', '../'].includes(target)) return 'home';
  if (target === '-') return otherWorkspaceLocation(current);
  if (target === '.' || target === './') return current;
  const name = target
    .replace(/^~\//, '')
    .replace(/^\.\.\//, '')
    .replace(/^\.\//, '')
    .replace(/\/+$/, '');
  return parseWorkspaceLocation(name);
}

/**
 * Interprets one line typed into the scene's terminal. Only a tiny, shell-flavoured vocabulary is
 * understood; everything else returns a friendly error so the prompt never throws.
 */
export function runWorkspaceCommand(
  input: string,
  current: WorkspaceLocation
): WorkspaceCommandResult | null {
  const [command, ...args] = input.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!command) return null;

  switch (command) {
    case 'cd': {
      if (args.length > 1) return { kind: 'error', text: 'cd: too many arguments' };
      const location = resolveCdTarget(args[0], current);
      return location
        ? { kind: 'cd', location }
        : { kind: 'error', text: `cd: no such directory: ${args[0]}` };
    }
    case 'ls':
      return { kind: 'output', text: WORKSPACE_LOCATIONS.map((name) => `${name}/`).join('  ') };
    case 'pwd':
      return { kind: 'output', text: WORKSPACE_LOCATION_COPY[current].path };
    case 'clear':
      return { kind: 'clear' };
    case 'help':
    case '?':
      return { kind: 'output', text: WORKSPACE_COMMAND_HELP };
    default: {
      // Typing a bare location name is a forgivable shortcut for `cd <name>`.
      const location = parseWorkspaceLocation(command);
      if (location && args.length === 0) return { kind: 'cd', location };
      return { kind: 'error', text: `${command}: command not found — ${WORKSPACE_COMMAND_HELP}` };
    }
  }
}
