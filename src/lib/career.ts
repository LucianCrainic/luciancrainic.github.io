import type { Experience } from '../config/schema';
import { normalizeTechLabel } from './tech-icons';

const monthIndex = (date: { year: number; month: number }): number => date.year * 12 + date.month;

/** Roles from the earliest to the latest start. */
export const chronological = (experience: readonly Experience[]): Experience[] =>
  [...experience].sort((left, right) => monthIndex(left.start_date) - monthIndex(right.start_date));

/** A compact role name for tabs and filters: "Software Development Engineer in Test" → "SDET". */
export const shortRole = (role: string): string =>
  role.replace(/Software Development Engineer in Test/i, 'SDET').trim();

export interface CompanyProgression {
  company: string;
  /** Roles held at the company, earliest first. */
  roles: Experience[];
  promotions: number;
  /** Months from the first role's start to the latest role's start. */
  monthsToLatest: number;
}

/** How the person progressed at the company of their current (or latest) role. */
export function companyProgression(experience: readonly Experience[]): CompanyProgression | null {
  const ordered = chronological(experience);
  const latest = ordered.find((item) => item.current) ?? ordered.at(-1);
  if (!latest) return null;
  const roles = ordered.filter((item) => item.company === latest.company);
  const first = roles[0] ?? latest;
  return {
    company: latest.company,
    roles,
    promotions: roles.length - 1,
    monthsToLatest: monthIndex(latest.start_date) - monthIndex(first.start_date)
  };
}

export interface TrajectoryPoint {
  label: string;
  hours: number;
  /** The role that delivered this point; null for the starting baseline. */
  roleId: string | null;
  role: string | null;
}

export interface Trajectory {
  id: string;
  subject: string;
  points: TrajectoryPoint[];
}

/**
 * Joins timed improvements that share an id across roles into one trajectory: the earliest
 * baseline, then each role's result in order. Only trajectories that more than one role moved
 * are returned, since a single before-and-after already reads on its own role.
 */
export function improvementTrajectories(experience: readonly Experience[]): Trajectory[] {
  const groups = new Map<string, Trajectory>();
  for (const role of chronological(experience)) {
    for (const improvement of role.improvements) {
      if (improvement.before_hours === undefined || improvement.after_hours === undefined) {
        continue;
      }
      let trajectory = groups.get(improvement.id);
      if (!trajectory) {
        trajectory = {
          id: improvement.id,
          subject: improvement.subject,
          points: [
            {
              label: improvement.before,
              hours: improvement.before_hours,
              roleId: null,
              role: null
            }
          ]
        };
        groups.set(improvement.id, trajectory);
      }
      trajectory.points.push({
        label: improvement.after,
        hours: improvement.after_hours,
        roleId: role.id,
        role: shortRole(role.role)
      });
    }
  }
  return [...groups.values()].filter((trajectory) => trajectory.points.length > 2);
}

/**
 * Bar length for a duration on a logarithmic scale, as a percentage of the longest. A log scale
 * keeps "under 2 hours" visible next to "1 week" while preserving the order of magnitude.
 */
export function logBarPercent(hours: number, maxHours: number, minPercent = 6): number {
  if (hours <= 0 || maxHours <= 1) return minPercent;
  const ratio = Math.log1p(hours) / Math.log1p(maxHours);
  return Math.round(Math.max(minPercent, Math.min(100, ratio * 100)));
}

/** The ids of the roles that list a tool among their technologies, practices, or standards. */
export function rolesUsing(tool: string, experience: readonly Experience[]): string[] {
  const key = normalizeTechLabel(tool);
  return experience
    .filter((role) =>
      [...role.technologies, ...role.practices, ...role.standards].some(
        (item) => normalizeTechLabel(item) === key
      )
    )
    .map((role) => role.id);
}

export interface TextSegment {
  text: string;
  expansion?: string;
}

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Splits text so each known abbreviation can render as an `<abbr>` with its expansion. */
export function abbreviate(
  text: string,
  abbreviations: ReadonlyArray<{ term: string; expansion: string }>
): TextSegment[] {
  const definitions = new Map(abbreviations.map(({ term, expansion }) => [term, expansion]));
  const terms = [...definitions.keys()].sort((left, right) => right.length - left.length);
  if (terms.length === 0) return [{ text }];
  const pattern = new RegExp(`\\b(${terms.map(escapeRegExp).join('|')})\\b`, 'g');
  return text
    .split(pattern)
    .filter(Boolean)
    .map((segment) => ({ text: segment, expansion: definitions.get(segment) }));
}
