import path from 'node:path';

export type MediaValidationLevel = 'error' | 'warning';

export interface MediaValidationIssue {
  code: 'missing-alt' | 'empty-alt' | 'decorative-alt' | 'filename-alt';
  level: MediaValidationLevel;
  message: string;
  source?: string;
  line?: number;
}

export interface ImageAlternativeTextInput {
  source: string;
  alt?: string;
  decorative?: boolean;
  line?: number;
  /**
   * Empty Markdown alt text can intentionally mark an image as decorative,
   * but that intent cannot be inferred statically. In that case callers can
   * request a warning instead of an error.
   */
  allowEmptyAsDecorative?: boolean;
}

export interface MarkdownImageReference {
  source: string;
  alt?: string;
  line: number;
  syntax: 'markdown' | 'markdown-reference' | 'html' | 'mdx';
  dynamicAlt?: boolean;
  dynamicSource?: boolean;
}

const EXTERNAL_SOURCE = /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i;

function lineAt(source: string, offset: number): number {
  return source.slice(0, offset).split('\n').length;
}

function maskCode(source: string): string {
  const preserveLines = (match: string) => match.replace(/[^\n]/g, ' ');

  return source
    .replace(/```[\s\S]*?```/g, preserveLines)
    .replace(/~~~[\s\S]*?~~~/g, preserveLines)
    .replace(/`[^`\n]*`/g, preserveLines);
}

function attribute(
  tag: string,
  name: string
): { value?: string; dynamic: boolean; present: boolean } {
  const pattern = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|\\{([^}]*)\\})`, 'i');
  const match = tag.match(pattern);

  if (!match) {
    return { dynamic: false, present: false };
  }

  if (match[3] !== undefined) {
    return {
      value: match[3].trim(),
      dynamic: true,
      present: true
    };
  }

  return {
    value: match[1] ?? match[2] ?? '',
    dynamic: false,
    present: true
  };
}

export function isFilenameAlternativeText(source: string, alternativeText: string): boolean {
  const sourceName = path.posix
    .basename(source.split(/[?#]/, 1)[0] ?? '')
    .replace(/\.[a-z0-9]+$/i, '');
  const normalize = (value: string) =>
    value
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const normalizedAlt = normalize(alternativeText);
  const normalizedName = normalize(sourceName);

  return Boolean(
    normalizedAlt &&
    normalizedName &&
    (normalizedAlt === normalizedName || normalizedAlt === normalize(path.posix.basename(source)))
  );
}

export function validateImageAlternativeText({
  source,
  alt,
  decorative = false,
  line,
  allowEmptyAsDecorative = false
}: ImageAlternativeTextInput): MediaValidationIssue[] {
  const value = alt?.trim();

  if (decorative) {
    return value
      ? [
          {
            code: 'decorative-alt',
            level: 'error',
            source,
            line,
            message: 'Decorative images must use an empty alt value.'
          }
        ]
      : [];
  }

  if (alt === undefined) {
    return [
      {
        code: 'missing-alt',
        level: 'error',
        source,
        line,
        message: `Image "${source}" is missing alternative text.`
      }
    ];
  }

  if (!value) {
    return [
      {
        code: 'empty-alt',
        level: allowEmptyAsDecorative ? 'warning' : 'error',
        source,
        line,
        message: allowEmptyAsDecorative
          ? `Image "${source}" has empty alt text. Confirm that it is decorative.`
          : `Meaningful image "${source}" needs descriptive alternative text.`
      }
    ];
  }

  if (isFilenameAlternativeText(source, value)) {
    return [
      {
        code: 'filename-alt',
        level: 'error',
        source,
        line,
        message: `Alternative text for "${source}" must describe the image, not repeat its filename.`
      }
    ];
  }

  return [];
}

export function extractMarkdownImages(markdown: string): MarkdownImageReference[] {
  const masked = maskCode(markdown);
  const images: MarkdownImageReference[] = [];
  const occupiedRanges: Array<[number, number]> = [];

  const markdownImage =
    /!\[([^\]]*)\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g;

  for (const match of masked.matchAll(markdownImage)) {
    const index = match.index ?? 0;
    images.push({
      alt: match[1],
      source: match[2] ?? match[3] ?? '',
      line: lineAt(masked, index),
      syntax: 'markdown'
    });
    occupiedRanges.push([index, index + match[0].length]);
  }

  const referenceImage = /!\[([^\]]*)\]\[([^\]]*)\]/g;
  for (const match of masked.matchAll(referenceImage)) {
    const index = match.index ?? 0;
    if (occupiedRanges.some(([start, end]) => index >= start && index < end)) {
      continue;
    }

    images.push({
      alt: match[1],
      source: `[${match[2] || match[1]}]`,
      line: lineAt(masked, index),
      syntax: 'markdown-reference'
    });
  }

  const elementImage = /<(img|Image)\b[^>]*>/g;
  for (const match of masked.matchAll(elementImage)) {
    const tag = match[0];
    const sourceAttribute = attribute(tag, 'src');
    const altAttribute = attribute(tag, 'alt');
    const source = sourceAttribute.value || '<dynamic source>';

    images.push({
      alt: altAttribute.present ? altAttribute.value : undefined,
      source,
      line: lineAt(masked, match.index ?? 0),
      syntax: match[1] === 'img' ? 'html' : 'mdx',
      dynamicAlt: altAttribute.dynamic,
      dynamicSource: sourceAttribute.dynamic || !sourceAttribute.present
    });
  }

  return images.sort((left, right) => left.line - right.line);
}

export function validateMarkdownImageAlternatives(markdown: string): MediaValidationIssue[] {
  return extractMarkdownImages(markdown).flatMap((image) => {
    if (image.dynamicAlt) {
      return [];
    }

    return validateImageAlternativeText({
      source: image.source,
      alt: image.alt,
      line: image.line,
      allowEmptyAsDecorative:
        image.syntax === 'markdown' ||
        image.syntax === 'markdown-reference' ||
        image.syntax === 'html' ||
        image.syntax === 'mdx'
    });
  });
}

export function isLocalMediaSource(source: string): boolean {
  return Boolean(source) && !EXTERNAL_SOURCE.test(source);
}

export function getBlogCoverSource(
  cover: string | { src: string } | undefined
): string | undefined {
  return typeof cover === 'string' ? cover : cover?.src;
}

export function resolveBlogMediaPath(
  readmePath: string,
  source: string,
  publicDirectory = path.resolve(process.cwd(), 'public')
): string | undefined {
  if (!isLocalMediaSource(source) || source.startsWith('[')) {
    return undefined;
  }

  const cleanSource = decodeURIComponent(source.split(/[?#]/, 1)[0] ?? '');

  return cleanSource.startsWith('/')
    ? path.resolve(publicDirectory, cleanSource.replace(/^\/+/, ''))
    : path.resolve(path.dirname(readmePath), cleanSource);
}
