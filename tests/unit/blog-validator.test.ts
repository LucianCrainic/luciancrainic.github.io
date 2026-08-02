import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { parseContentValidationArguments, validateContent } from '../../scripts/validate-content';

const temporaryDirectories: string[] = [];

async function createWorkspace(): Promise<string> {
  const workspace = await mkdtemp(path.join(tmpdir(), 'portfolio-blog-content-'));
  temporaryDirectories.push(workspace);
  await mkdir(path.join(workspace, 'content/blog/posts'), { recursive: true });
  await mkdir(path.join(workspace, 'public'), { recursive: true });
  return workspace;
}

async function writePost(workspace: string, folder: string, source: string): Promise<void> {
  const postDirectory = path.join(workspace, 'content/blog/posts', folder);
  await mkdir(postDirectory, { recursive: true });
  await writeFile(path.join(postDirectory, 'README.md'), source);
}

function article(frontmatter = '', body = 'Article body.'): string {
  return `---
title: "Example article"
description: "An example description."
published: 2026-07-29
category: passion
tags:
  - hpc
draft: false
featured: false
${frontmatter}---

${body}
`;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, {
        recursive: true,
        force: true
      })
    )
  );
});

describe('content validator', () => {
  it('parses a custom content directory from CLI arguments', () => {
    expect(parseContentValidationArguments(['--content-dir', '../blogs/posts'])).toEqual({
      contentDirectory: '../blogs/posts'
    });
    expect(parseContentValidationArguments(['--content-dir=../blogs/posts'])).toEqual({
      contentDirectory: '../blogs/posts'
    });
    expect(() => parseContentValidationArguments(['--content-dir'])).toThrow(
      '--content-dir requires a directory path.'
    );
  });

  it('validates a README-based post and returns its stable slug', async () => {
    const workspace = await createWorkspace();
    await writePost(workspace, 'Memory Notes', article());

    const result = await validateContent({
      cwd: workspace
    });

    expect(result.valid).toBe(true);
    expect(result.posts).toEqual([
      expect.objectContaining({
        slug: 'memory-notes',
        draft: false
      })
    ]);
  });

  it('validates an explicit content directory and adjacent media', async () => {
    const workspace = await createWorkspace();
    const externalContent = path.join(workspace, 'external-blogs', 'posts');
    const postDirectory = path.join(externalContent, 'external-post');
    const publicImages = path.join(workspace, 'public', 'images');
    await mkdir(postDirectory, { recursive: true });
    await mkdir(publicImages, { recursive: true });
    await writeFile(
      path.join(postDirectory, 'cover.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg"/>'
    );
    await writeFile(
      path.join(publicImages, 'shared.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg"/>'
    );
    await writeFile(
      path.join(postDirectory, 'README.md'),
      article(
        'cover: ./cover.svg\ncover_alt: Processor tiles linked by memory channels\n',
        '![Shared architecture diagram](/images/shared.svg)'
      ).replace('draft: false', 'draft: true')
    );

    const result = await validateContent({
      cwd: workspace,
      contentDirectory: externalContent
    });

    expect(result.valid).toBe(true);
    expect(result.posts).toEqual([
      expect.objectContaining({
        slug: 'external-post',
        draft: true
      })
    ]);
  });

  it('reports a missing custom content directory', async () => {
    const workspace = await createWorkspace();
    const missingDirectory = path.join(workspace, 'missing-posts');

    const result = await validateContent({
      cwd: workspace,
      contentDirectory: missingDirectory
    });

    expect(result.valid).toBe(false);
    expect(result.issues).toEqual([
      expect.objectContaining({
        level: 'error',
        file: 'missing-posts',
        message: expect.stringContaining('No blog posts found')
      })
    ]);
  });

  it('reports duplicate explicit slugs with the source file', async () => {
    const workspace = await createWorkspace();
    await writePost(workspace, 'first', article('slug: same-route\n'));
    await writePost(workspace, 'second', article('slug: same-route\n'));

    const result = await validateContent({
      cwd: workspace
    });

    expect(result.valid).toBe(false);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          level: 'error',
          path: 'slug',
          message: expect.stringContaining('already used')
        })
      ])
    );
  });

  it('reports missing alt text and missing local image files', async () => {
    const workspace = await createWorkspace();
    await writePost(workspace, 'broken-image', article('', '<img src="./missing.png">'));

    const result = await validateContent({
      cwd: workspace
    });

    expect(result.valid).toBe(false);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: expect.stringContaining('missing alternative text')
        }),
        expect.objectContaining({
          message: expect.stringContaining('does not exist')
        })
      ])
    );
  });

  it('requires accessible titles and descriptions in Mermaid diagrams', async () => {
    const workspace = await createWorkspace();
    await writePost(
      workspace,
      'diagram',
      article('', ['```mermaid', 'flowchart LR', '  Draft --> Release', '```'].join('\n'))
    );

    const result = await validateContent({ cwd: workspace });

    expect(result.valid).toBe(false);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ message: expect.stringContaining('accTitle') }),
        expect.objectContaining({ message: expect.stringContaining('accDescr') })
      ])
    );
  });

  it('accepts an accessible Mermaid diagram', async () => {
    const workspace = await createWorkspace();
    await writePost(
      workspace,
      'diagram',
      article(
        '',
        [
          '```mermaid',
          'flowchart LR',
          '  accTitle: Release flow',
          '  accDescr: A draft becomes a release.',
          '  Draft --> Release',
          '```'
        ].join('\n')
      )
    );

    const result = await validateContent({ cwd: workspace });

    expect(result.valid).toBe(true);
  });
});
