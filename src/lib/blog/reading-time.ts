import type { ReadingTime } from '../../types/blog';

export const DEFAULT_WORDS_PER_MINUTE = 220;

function readableMarkdown(markdown: string): string {
  return markdown
    .replace(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/```[^\n]*\n([\s\S]*?)```/g, ' $1 ')
    .replace(/~~~[^\n]*\n([\s\S]*?)~~~/g, ' $1 ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, ' $1 ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, ' $1 ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#>*_`~|=-]/g, ' ');
}

export function countReadableWords(markdown: string): number {
  const words = readableMarkdown(markdown).match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu);
  return words?.length ?? 0;
}

export function estimateReadingTime(
  markdown: string,
  wordsPerMinute = DEFAULT_WORDS_PER_MINUTE
): ReadingTime {
  if (!Number.isFinite(wordsPerMinute) || wordsPerMinute <= 0) {
    throw new RangeError('wordsPerMinute must be a positive number.');
  }

  const words = countReadableWords(markdown);
  const minutes = Math.max(1, Math.ceil(words / wordsPerMinute));

  return {
    words,
    minutes,
    text: `${minutes} min read`
  };
}
