/**
 * A small build-time highlighter for Robot Framework source, used by the Verify demo.
 *
 * It follows the parts of the syntax a short example needs: section headers, test and keyword
 * names, settings such as `[Tags]`, keyword calls, `${variable}` assignments and references,
 * `...` continuations, and comments. Cells are separated by two or more spaces, or a tab.
 */
export type RobotTokenKind =
  | 'header'
  | 'name'
  | 'setting'
  | 'keyword'
  | 'variable'
  | 'argument'
  | 'operator'
  | 'comment'
  | 'space';

export interface RobotToken {
  kind: RobotTokenKind;
  text: string;
}

type RobotSection = 'settings' | 'variables' | 'cases' | 'keywords' | 'other';

const CELL_SEPARATOR = /( {2,}|\t+)/;
const VARIABLE = /([$@&%]\{[^}]*\})/;
const ASSIGNMENT = /^[$@&]\{[^}]+\}\s*=?$/;

function sectionOf(header: string): RobotSection {
  const name = header.replace(/\*/g, '').trim().toLocaleLowerCase();
  if (name.startsWith('setting')) return 'settings';
  if (name.startsWith('variable')) return 'variables';
  if (name.startsWith('test case') || name.startsWith('task')) return 'cases';
  if (name.startsWith('keyword')) return 'keywords';
  return 'other';
}

/** Splits an argument cell so embedded `${variables}` are highlighted on their own. */
function argumentTokens(cell: string): RobotToken[] {
  return cell
    .split(VARIABLE)
    .filter(Boolean)
    .map((text) => ({ kind: VARIABLE.test(text) ? 'variable' : 'argument', text }));
}

/** Tokenizes the cells after the first meaningful cell of a row. */
function trailingTokens(cells: string[]): RobotToken[] {
  return cells.flatMap((cell) =>
    CELL_SEPARATOR.test(cell) && !cell.trim()
      ? [{ kind: 'space', text: cell }]
      : argumentTokens(cell)
  );
}

function rowTokens(line: string, section: RobotSection): RobotToken[] {
  const indent = /^\s*/.exec(line)?.[0] ?? '';
  const cells = line.slice(indent.length).split(CELL_SEPARATOR);
  const tokens: RobotToken[] = indent ? [{ kind: 'space', text: indent }] : [];
  const [first = '', ...rest] = cells;

  if (!indent) {
    if (section === 'settings') return [{ kind: 'setting', text: first }, ...trailingTokens(rest)];
    if (section === 'variables') return [...argumentTokens(first), ...trailingTokens(rest)];
    return [{ kind: 'name', text: line }];
  }

  if (/^\[.+\]$/.test(first))
    return [...tokens, { kind: 'setting', text: first }, ...trailingTokens(rest)];
  if (first === '...')
    return [...tokens, { kind: 'operator', text: first }, ...trailingTokens(rest)];

  // `${result}=    Keyword    args`: assignments come first, then the keyword call.
  const row = [...tokens];
  let index = 0;
  const meaningful = cells.filter((cell) => !(CELL_SEPARATOR.test(cell) && !cell.trim()));
  while (meaningful[index] && ASSIGNMENT.test(meaningful[index]!)) index += 1;
  let seen = 0;
  let keywordPlaced = false;
  for (const cell of cells) {
    if (CELL_SEPARATOR.test(cell) && !cell.trim()) {
      row.push({ kind: 'space', text: cell });
    } else if (seen < index) {
      row.push({ kind: 'variable', text: cell });
      seen += 1;
    } else if (!keywordPlaced) {
      row.push({ kind: 'keyword', text: cell });
      keywordPlaced = true;
    } else {
      row.push(...argumentTokens(cell));
    }
  }
  return row;
}

/** Tokenizes Robot Framework source into one token list per line. */
export function highlightRobot(source: string): RobotToken[][] {
  let section: RobotSection = 'other';
  return source
    .replace(/\s+$/, '')
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return [];
      if (trimmed.startsWith('***')) {
        section = sectionOf(trimmed);
        return [{ kind: 'header', text: line }];
      }
      if (trimmed.startsWith('#')) {
        const indent = line.slice(0, line.length - line.trimStart().length);
        return [
          ...(indent ? [{ kind: 'space' as const, text: indent }] : []),
          { kind: 'comment', text: trimmed }
        ];
      }
      return rowTokens(line, section);
    });
}

/** The first test or task name in the source, used for the run's result line. */
export function firstTestName(source: string): string | null {
  let inCases = false;
  for (const line of source.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('***')) {
      inCases = sectionOf(trimmed) === 'cases';
    } else if (inCases && trimmed && !/^\s/.test(line) && !trimmed.startsWith('#')) {
      return trimmed;
    }
  }
  return null;
}
