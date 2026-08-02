import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createCvApiUrl,
  hasPdfSignature,
  syncCv,
  validateCvConfig,
  type CvConfig
} from '../../scripts/sync-cv';

const cvConfig: CvConfig = {
  repository: 'LucianCrainic/curriculumvitae',
  branch: 'main',
  themes: {
    light: {
      source_path: 'output/pdf/Lucian-Crainic-CV-light.pdf',
      output_filename: 'Lucian-Crainic-CV-light.pdf'
    },
    dark: {
      source_path: 'output/pdf/Lucian-Crainic-CV-dark.pdf',
      output_filename: 'Lucian-Crainic-CV-dark.pdf'
    }
  }
};

const pdfBytes = new TextEncoder().encode('%PDF-1.7\n% fixture\n');
const temporaryDirectories: string[] = [];

async function createTemporaryProject(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), 'portfolio-cv-test-'));
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true }))
  );
});

describe('CV configuration', () => {
  it('accepts the configured repository-relative PDF source', () => {
    expect(validateCvConfig(cvConfig)).toEqual(cvConfig);
  });

  it.each([
    [{ ...cvConfig, repository: 'invalid' }, 'owner/repository'],
    [
      {
        ...cvConfig,
        themes: {
          ...cvConfig.themes,
          light: { ...cvConfig.themes.light, source_path: '../main.pdf' }
        }
      },
      'repository-relative'
    ],
    [
      {
        ...cvConfig,
        themes: {
          ...cvConfig.themes,
          light: { ...cvConfig.themes.light, output_filename: '../main.pdf' }
        }
      },
      'plain filename'
    ],
    [
      {
        ...cvConfig,
        themes: {
          ...cvConfig.themes,
          light: { ...cvConfig.themes.light, output_filename: 'main.txt' }
        }
      },
      'ending in .pdf'
    ],
    [
      {
        ...cvConfig,
        themes: {
          ...cvConfig.themes,
          dark: {
            ...cvConfig.themes.dark,
            output_filename: cvConfig.themes.light.output_filename
          }
        }
      },
      'must be unique'
    ]
  ])('rejects unsafe or malformed values', (candidate, expectedMessage) => {
    expect(() => validateCvConfig(candidate)).toThrow(expectedMessage);
  });

  it('builds a GitHub Contents API URL without embedding credentials', () => {
    const url = createCvApiUrl({ ...cvConfig, branch: 'release/cv 2026' }, 'dark');

    expect(url.origin).toBe('https://api.github.com');
    expect(url.pathname).toBe(
      '/repos/LucianCrainic/curriculumvitae/contents/output/pdf/Lucian-Crainic-CV-dark.pdf'
    );
    expect(url.searchParams.get('ref')).toBe('release/cv 2026');
    expect(url.toString()).not.toContain('token');
  });
});

describe('CV synchronization', () => {
  it('recognizes PDF data by its file signature', () => {
    expect(hasPdfSignature(pdfBytes)).toBe(true);
    expect(hasPdfSignature(new TextEncoder().encode('<html>not a PDF</html>'))).toBe(false);
  });

  it('downloads both valid PDFs to their configured stable filenames', async () => {
    const projectRoot = await createTemporaryProject();
    const fetchImplementation = vi.fn<typeof fetch>(async () => new Response(pdfBytes));
    vi.spyOn(console, 'info').mockImplementation(() => undefined);

    const result = await syncCv(cvConfig, {
      projectRoot,
      fetchImplementation,
      token: 'test-token'
    });

    expect(result.light.status).toBe('downloaded');
    expect(result.dark.status).toBe('downloaded');
    expect(fetchImplementation).toHaveBeenCalledTimes(2);
    await Promise.all(
      Object.values(cvConfig.themes).map(async ({ output_filename }) => {
        expect(await readFile(path.join(projectRoot, 'public/cv', output_filename))).toEqual(
          Buffer.from(pdfBytes)
        );
      })
    );

    fetchImplementation.mock.calls.forEach(([, request]) => {
      expect(new Headers(request?.headers).get('Authorization')).toBe('Bearer test-token');
    });
  });

  it('reuses an existing valid PDF when GitHub is unavailable', async () => {
    const projectRoot = await createTemporaryProject();
    const outputDirectory = path.join(projectRoot, 'public', 'cv');
    await mkdir(outputDirectory, { recursive: true });
    await Promise.all(
      Object.values(cvConfig.themes).map(({ output_filename }) =>
        writeFile(path.join(outputDirectory, output_filename), pdfBytes)
      )
    );
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const result = await syncCv(cvConfig, {
      projectRoot,
      fetchImplementation: vi.fn<typeof fetch>(async () => {
        throw new Error('network unavailable');
      }),
      token: ''
    });

    expect(result.light.status).toBe('reused');
    expect(result.dark.status).toBe('reused');
  });

  it('reports an unavailable document when no valid cache exists', async () => {
    const projectRoot = await createTemporaryProject();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const result = await syncCv(cvConfig, {
      projectRoot,
      fetchImplementation: vi.fn<typeof fetch>(
        async () => new Response('not found', { status: 404, statusText: 'Not Found' })
      ),
      token: ''
    });

    expect(result.light.status).toBe('unavailable');
    expect(result.dark.status).toBe('unavailable');
  });
});
