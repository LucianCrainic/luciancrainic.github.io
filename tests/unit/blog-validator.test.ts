import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { validateContent } from '../../scripts/validate-content';

const temporaryDirectories: string[] = [];

async function createWorkspace(): Promise<string> {
  const workspace = await mkdtemp(path.join(tmpdir(), 'portfolio-blog-content-'));
  temporaryDirectories.push(workspace);
  await mkdir(path.join(workspace, 'content/blog'), { recursive: true });
  await mkdir(path.join(workspace, 'public'), { recursive: true });
  return workspace;
}

async function writePost(workspace: string, folder: string, source: string): Promise<void> {
  const postDirectory = path.join(workspace, 'content/blog', folder);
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
});
