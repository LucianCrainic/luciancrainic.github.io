const README_FILE = /(?:^|\/)readme(?:\.(?:md|mdx))?$/i;
const CONTENT_EXTENSION = /\.(?:md|mdx)$/i;

function slugifySegment(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

export function normalizeBlogSlug(value: string): string {
  const normalized = value
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');

  return normalized.split('/').map(slugifySegment).filter(Boolean).join('-');
}

/**
 * Astro's glob loader may expose an id as either `post/README.md`,
 * `post/README`, or a path already reduced to `post`. All forms map to the
 * same stable, URL-safe slug.
 */
export function slugFromEntryId(entryId: string, explicitSlug?: string): string {
  if (explicitSlug) {
    const slug = normalizeBlogSlug(explicitSlug);
    if (!slug) {
      throw new Error(`Cannot create a blog slug from "${explicitSlug}".`);
    }
    return slug;
  }

  let path = entryId
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .replace(CONTENT_EXTENSION, '');

  if (README_FILE.test(path)) {
    path = path.replace(README_FILE, '');
  }

  const slug = normalizeBlogSlug(path);
  if (!slug) {
    throw new Error(
      `Cannot create a blog slug from entry id "${entryId}". Put the README in a named post folder or set frontmatter.slug.`
    );
  }

  return slug;
}
