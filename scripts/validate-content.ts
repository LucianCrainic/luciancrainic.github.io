import { access, readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { parse as parseYaml } from 'yaml';

import {
  extractMarkdownImages,
  resolveBlogMediaPath,
  validateImageAlternativeText,
  validateMarkdownImageAlternatives
} from '../src/lib/blog/media';
import { blogFrontmatterSchema } from '../src/lib/blog/schema';
import { slugFromEntryId } from '../src/lib/blog/slug';

export interface ContentValidationIssue {
  level: 'error' | 'warning';
  file: string;
  message: string;
  line?: number;
  path?: string;
}

export interface ValidatedContentPost {
  file: string;
  slug: string;
  title: string;
  draft: boolean;
}

export interface ContentValidationResult {
  valid: boolean;
  posts: ValidatedContentPost[];
  issues: ContentValidationIssue[];
}

export interface ValidateContentOptions {
  contentDirectory?: string;
  publicDirectory?: string;
  cwd?: string;
}

export interface ContentValidationCliOptions {
  contentDirectory?: string;
}

interface FrontmatterDocument {
  frontmatter: unknown;
  body: string;
}

const FRONTMATTER = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const SUPPORTED_COVER = /\.(?:avif|jpe?g|png|svg|webp)$/i;

function validateMermaidAccessibility(body: string): Array<{ line: number; message: string }> {
  const lines = body.split(/\r?\n/);
  const issues: Array<{ line: number; message: string }> = [];

  for (let index = 0; index < lines.length; index += 1) {
    const opening = lines[index]?.match(/^\s*(`{3,}|~{3,})mermaid\s*$/);
    if (!opening) continue;

    const marker = opening[1]![0]!;
    const minimumLength = opening[1]!.length;
    let closing = index + 1;
    while (
      closing < lines.length &&
      !new RegExp(`^\\s*${marker}{${minimumLength},}\\s*$`).test(lines[closing] ?? '')
    ) {
      closing += 1;
    }

    const diagram = lines.slice(index + 1, closing).join('\n');
    if (!/^\s*accTitle:\s*\S.+$/m.test(diagram)) {
      issues.push({
        line: index + 1,
        message: 'Mermaid diagrams require a non-empty accTitle for an accessible title.'
      });
    }
    if (!/^\s*accDescr:\s*\S.+$/m.test(diagram)) {
      issues.push({
        line: index + 1,
        message: 'Mermaid diagrams require a non-empty accDescr for an accessible description.'
      });
    }

    index = closing;
  }

  return issues;
}

export function parseContentValidationArguments(args: string[]): ContentValidationCliOptions {
  let contentDirectory: string | undefined;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];

    if (argument === '--') {
      continue;
    }

    if (argument === '--content-dir') {
      const value = args[index + 1];
      if (!value || value.startsWith('--')) {
        throw new Error('--content-dir requires a directory path.');
      }

      contentDirectory = value;
      index += 1;
      continue;
    }

    if (argument?.startsWith('--content-dir=')) {
      const value = argument.slice('--content-dir='.length);
      if (!value) {
        throw new Error('--content-dir requires a directory path.');
      }

      contentDirectory = value;
      continue;
    }

    throw new Error(`Unknown content validation argument: ${argument}`);
  }

  return { contentDirectory };
}

function relativeDisplayPath(file: string, cwd: string): string {
  const relative = path.relative(cwd, file);
  return relative && !relative.startsWith('..') ? relative : file;
}

export function parseFrontmatterDocument(source: string, file = 'README.md'): FrontmatterDocument {
  const match = source.match(FRONTMATTER);

  if (!match) {
    throw new Error(`${file} must begin with YAML frontmatter enclosed by --- delimiters.`);
  }

  let frontmatter: unknown;
  try {
    frontmatter = parseYaml(match[1] ?? '');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown YAML parsing error.';
    throw new Error(`Invalid YAML frontmatter: ${message}`, {
      cause: error
    });
  }

  return {
    frontmatter,
    body: source.slice(match[0].length)
  };
}

async function discoverReadmes(directory: string): Promise<string[]> {
  const discovered: string[] = [];

  async function visit(currentDirectory: string): Promise<void> {
    let entries;
    try {
      entries = await readdir(currentDirectory, {
        withFileTypes: true
      });
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        return;
      }
      throw error;
    }

    for (const entry of entries) {
      const entryPath = path.join(currentDirectory, entry.name);
      if (entry.isDirectory()) {
        await visit(entryPath);
      } else if (entry.isFile() && /^README\.(?:md|mdx)$/.test(entry.name)) {
        discovered.push(entryPath);
      }
    }
  }

  await visit(directory);
  return discovered.sort();
}

async function localFileExists(file: string): Promise<boolean> {
  try {
    await access(file);
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

function zodPath(segments: PropertyKey[]): string {
  return segments.map(String).join('.');
}

export async function validateContent(
  options: ValidateContentOptions = {}
): Promise<ContentValidationResult> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const contentDirectory = path.resolve(
    cwd,
    options.contentDirectory ?? path.join('content', 'blog', 'posts')
  );
  const publicDirectory = path.resolve(options.publicDirectory ?? path.join(cwd, 'public'));
  const readmes = await discoverReadmes(contentDirectory);
  const issues: ContentValidationIssue[] = [];
  const posts: ValidatedContentPost[] = [];
  const slugs = new Map<string, string>();

  if (readmes.length === 0) {
    issues.push({
      level: 'error',
      file: relativeDisplayPath(contentDirectory, cwd),
      message: 'No blog posts found. Add a post as content/blog/posts/<slug>/README.md.'
    });
  }

  for (const readme of readmes) {
    const displayFile = relativeDisplayPath(readme, cwd);
    let document: FrontmatterDocument;

    try {
      document = parseFrontmatterDocument(await readFile(readme, 'utf8'), displayFile);
    } catch (error) {
      issues.push({
        level: 'error',
        file: displayFile,
        message: error instanceof Error ? error.message : 'Could not read this content file.'
      });
      continue;
    }

    const parsed = blogFrontmatterSchema.safeParse(document.frontmatter);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        issues.push({
          level: 'error',
          file: displayFile,
          path: zodPath(issue.path),
          message: issue.message
        });
      }
      continue;
    }

    const entryId = path.relative(contentDirectory, readme).split(path.sep).join('/');
    let slug: string;

    try {
      slug = slugFromEntryId(entryId, parsed.data.slug);
    } catch (error) {
      issues.push({
        level: 'error',
        file: displayFile,
        path: 'slug',
        message: error instanceof Error ? error.message : 'Could not generate a slug.'
      });
      continue;
    }

    const duplicate = slugs.get(slug);
    if (duplicate) {
      issues.push({
        level: 'error',
        file: displayFile,
        path: 'slug',
        message: `Slug "${slug}" is already used by ${duplicate}.`
      });
    } else {
      slugs.set(slug, displayFile);
    }

    posts.push({
      file: displayFile,
      slug,
      title: parsed.data.title,
      draft: parsed.data.draft
    });

    if (parsed.data.cover && !SUPPORTED_COVER.test(parsed.data.cover)) {
      issues.push({
        level: 'error',
        file: displayFile,
        path: 'cover',
        message: 'Blog covers must be AVIF, JPEG, PNG, SVG, or WebP files.'
      });
    }

    if (parsed.data.cover) {
      for (const mediaIssue of validateImageAlternativeText({
        source: parsed.data.cover,
        alt: parsed.data.cover_alt
      })) {
        issues.push({
          level: mediaIssue.level,
          file: displayFile,
          path: 'cover_alt',
          message: mediaIssue.message
        });
      }

      let coverPath: string | undefined;
      try {
        coverPath = resolveBlogMediaPath(readme, parsed.data.cover, publicDirectory);
      } catch {
        issues.push({
          level: 'error',
          file: displayFile,
          path: 'cover',
          message: `Cover path "${parsed.data.cover}" contains invalid URL encoding.`
        });
      }

      if (coverPath && !(await localFileExists(coverPath))) {
        issues.push({
          level: 'error',
          file: displayFile,
          path: 'cover',
          message: `Cover file "${parsed.data.cover}" does not exist.`
        });
      }
    }

    for (const mediaIssue of validateMarkdownImageAlternatives(document.body)) {
      issues.push({
        level: mediaIssue.level,
        file: displayFile,
        line: mediaIssue.line,
        message: mediaIssue.message
      });
    }

    for (const image of extractMarkdownImages(document.body)) {
      if (image.dynamicSource) {
        continue;
      }

      let mediaPath: string | undefined;
      try {
        mediaPath = resolveBlogMediaPath(readme, image.source, publicDirectory);
      } catch {
        issues.push({
          level: 'error',
          file: displayFile,
          line: image.line,
          message: `Image path "${image.source}" contains invalid URL encoding.`
        });
        continue;
      }

      if (mediaPath && !(await localFileExists(mediaPath))) {
        issues.push({
          level: 'error',
          file: displayFile,
          line: image.line,
          message: `Referenced image "${image.source}" does not exist.`
        });
      }
    }

    for (const mermaidIssue of validateMermaidAccessibility(document.body)) {
      issues.push({
        level: 'error',
        file: displayFile,
        line: mermaidIssue.line,
        message: mermaidIssue.message
      });
    }
  }

  return {
    valid: !issues.some((issue) => issue.level === 'error'),
    posts: posts.sort((left, right) => left.slug.localeCompare(right.slug)),
    issues
  };
}

function formatIssue(issue: ContentValidationIssue): string {
  const location = [issue.file, issue.line ? `line ${issue.line}` : undefined, issue.path]
    .filter(Boolean)
    .join(':');
  return `${issue.level === 'error' ? 'ERROR' : 'WARN'} ${location} — ${issue.message}`;
}

async function main(): Promise<void> {
  let cliOptions: ContentValidationCliOptions;

  try {
    cliOptions = parseContentValidationArguments(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Invalid content validation arguments.');
    process.exitCode = 1;
    return;
  }

  const result = await validateContent({
    contentDirectory: cliOptions.contentDirectory
  });

  for (const issue of result.issues) {
    const output = issue.level === 'error' ? console.error : console.warn;
    output(formatIssue(issue));
  }

  if (!result.valid) {
    console.error(
      `Content validation failed with ${result.issues.filter((issue) => issue.level === 'error').length} error(s).`
    );
    process.exitCode = 1;
    return;
  }

  const warningCount = result.issues.filter((issue) => issue.level === 'warning').length;
  console.log(
    `Validated ${result.posts.length} blog post(s)${warningCount ? ` with ${warningCount} warning(s)` : ''}.`
  );
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';

if (import.meta.url === invokedPath) {
  await main();
}
