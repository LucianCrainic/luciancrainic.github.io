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
  source_path: 'src/main.pdf',
  output_filename: 'Lucian-Crainic-CV.pdf'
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
    [{ ...cvConfig, source_path: '../main.pdf' }, 'repository-relative'],
    [{ ...cvConfig, output_filename: '../main.pdf' }, 'plain filename'],
    [{ ...cvConfig, output_filename: 'main.txt' }, 'ending in .pdf']
  ])('rejects unsafe or malformed values', (candidate, expectedMessage) => {
    expect(() => validateCvConfig(candidate)).toThrow(expectedMessage);
  });

  it('builds a GitHub Contents API URL without embedding credentials', () => {
    const url = createCvApiUrl({ ...cvConfig, branch: 'release/cv 2026' });

    expect(url.origin).toBe('https://api.github.com');
    expect(url.pathname).toBe('/repos/LucianCrainic/curriculumvitae/contents/src/main.pdf');
    expect(url.searchParams.get('ref')).toBe('release/cv 2026');
    expect(url.toString()).not.toContain('token');
  });
});

describe('CV synchronization', () => {
  it('recognizes PDF data by its file signature', () => {
    expect(hasPdfSignature(pdfBytes)).toBe(true);
    expect(hasPdfSignature(new TextEncoder().encode('<html>not a PDF</html>'))).toBe(false);
  });

  it('downloads a valid PDF to the configured stable filename', async () => {
    const projectRoot = await createTemporaryProject();
    const fetchImplementation = vi.fn<typeof fetch>(async () => new Response(pdfBytes));
    vi.spyOn(console, 'info').mockImplementation(() => undefined);

    const result = await syncCv(cvConfig, {
      projectRoot,
      fetchImplementation,
      token: 'test-token'
    });

    expect(result.status).toBe('downloaded');
    expect(fetchImplementation).toHaveBeenCalledOnce();
    expect(await readFile(path.join(projectRoot, 'public/cv/Lucian-Crainic-CV.pdf'))).toEqual(
      Buffer.from(pdfBytes)
    );

    const request = fetchImplementation.mock.calls[0]?.[1];
    expect(new Headers(request?.headers).get('Authorization')).toBe('Bearer test-token');
  });

  it('reuses an existing valid PDF when GitHub is unavailable', async () => {
    const projectRoot = await createTemporaryProject();
    const outputDirectory = path.join(projectRoot, 'public', 'cv');
    await mkdir(outputDirectory, { recursive: true });
    await writeFile(path.join(outputDirectory, cvConfig.output_filename), pdfBytes);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const result = await syncCv(cvConfig, {
      projectRoot,
      fetchImplementation: vi.fn<typeof fetch>(async () => {
        throw new Error('network unavailable');
      }),
      token: ''
    });

    expect(result.status).toBe('reused');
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

    expect(result.status).toBe('unavailable');
  });
});
