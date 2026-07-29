import { describe, expect, it } from 'vitest';

import {
  extractMarkdownImages,
  isFilenameAlternativeText,
  validateImageAlternativeText,
  validateMarkdownImageAlternatives
} from '../../src/lib/blog/media';
import { blogFrontmatterSchema } from '../../src/lib/blog/schema';

const validFrontmatter = {
  title: 'A valid title',
  description: 'A valid description.',
  published: '2026-07-29',
  category: 'passion',
  tags: ['hpc'],
  draft: false,
  featured: false
};

describe('blog cover accessibility', () => {
  it('requires descriptive alternative text for a cover', () => {
    const result = blogFrontmatterSchema.safeParse({
      ...validFrontmatter,
      cover: './cover.webp'
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.join('.') === 'cover_alt')).toBe(true);
    }
  });

  it('accepts a cover with descriptive alt and parses dates', () => {
    const result = blogFrontmatterSchema.safeParse({
      ...validFrontmatter,
      cover: './cover.webp',
      cover_alt: 'Memory channels connecting processor tiles'
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.published).toEqual(new Date('2026-07-29T00:00:00.000Z'));
    }
  });

  it('rejects impossible dates and updates before publication', () => {
    expect(
      blogFrontmatterSchema.safeParse({
        ...validFrontmatter,
        published: '2026-02-30'
      }).success
    ).toBe(false);
    expect(
      blogFrontmatterSchema.safeParse({
        ...validFrontmatter,
        updated: '2026-07-28'
      }).success
    ).toBe(false);
  });
});

describe('image alternative-text validation', () => {
  it('rejects missing meaningful alt and non-empty decorative alt', () => {
    expect(
      validateImageAlternativeText({
        source: './diagram.png'
      })[0]?.code
    ).toBe('missing-alt');
    expect(
      validateImageAlternativeText({
        source: './divider.svg',
        alt: 'Decorative divider',
        decorative: true
      })[0]?.code
    ).toBe('decorative-alt');
  });

  it('detects filename-only alt text', () => {
    expect(
      isFilenameAlternativeText('./memory-bandwidth-chart.webp', 'memory bandwidth chart')
    ).toBe(true);
    expect(
      isFilenameAlternativeText(
        './memory-bandwidth-chart.webp',
        'Bandwidth rises across four measured configurations'
      )
    ).toBe(false);
  });

  it('flags a filename-only cover description during validation', () => {
    expect(
      validateImageAlternativeText({
        source: './memory-bandwidth-chart.webp',
        alt: 'memory bandwidth chart'
      })[0]?.code
    ).toBe('filename-alt');
  });

  it('extracts Markdown, HTML, and MDX images but ignores code', () => {
    const markdown = [
      '![Benchmark result](./result.webp)',
      '<img src="/images/photo.png" alt="Test rig connections">',
      '<Image src={cover} alt={coverAlt} />',
      '```md',
      '![Not content](./ignored.png)',
      '```'
    ].join('\n');

    const images = extractMarkdownImages(markdown);
    expect(images.map((image) => image.syntax)).toEqual(['markdown', 'html', 'mdx']);
    expect(images[2]?.dynamicSource).toBe(true);
  });

  it('reports missing HTML alt and warns on ambiguous empty alt', () => {
    const issues = validateMarkdownImageAlternatives(
      ['<img src="./missing.png">', '![](./possibly-decorative.svg)'].join('\n')
    );

    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'missing-alt',
          level: 'error'
        }),
        expect.objectContaining({
          code: 'empty-alt',
          level: 'warning'
        })
      ])
    );
  });
});
