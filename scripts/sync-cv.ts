import { mkdir, open, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadSiteConfig } from '../src/lib/config';

const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));
const DEFAULT_TIMEOUT_MS = 30_000;
const PDF_SIGNATURE = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);

export interface CvConfig {
  repository: string;
  branch: string;
  source_path: string;
  output_filename: string;
}

export interface SyncCvOptions {
  projectRoot?: string;
  fetchImplementation?: typeof fetch;
  token?: string;
  timeoutMs?: number;
}

export type SyncCvResult =
  | { status: 'downloaded'; outputPath: string; bytes: number }
  | { status: 'reused'; outputPath: string }
  | { status: 'unavailable'; outputPath: string };

function requireNonEmpty(value: string, key: keyof CvConfig): string {
  const normalized = value.trim();

  if (!normalized) {
    throw new Error(`cv.${key} must be a non-empty string.`);
  }

  return normalized;
}

export function validateCvConfig(config: CvConfig): CvConfig {
  const repository = requireNonEmpty(config.repository, 'repository');
  const branch = requireNonEmpty(config.branch, 'branch');
  const sourcePath = requireNonEmpty(config.source_path, 'source_path');
  const outputFilename = requireNonEmpty(config.output_filename, 'output_filename');

  if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) {
    throw new Error('cv.repository must use the "owner/repository" format.');
  }

  if (
    sourcePath.startsWith('/') ||
    sourcePath.split('/').some((segment) => segment === '..' || segment === '')
  ) {
    throw new Error('cv.source_path must be a safe repository-relative path.');
  }

  if (
    outputFilename !== path.basename(outputFilename) ||
    !outputFilename.toLowerCase().endsWith('.pdf')
  ) {
    throw new Error('cv.output_filename must be a plain filename ending in .pdf.');
  }

  return {
    repository,
    branch,
    source_path: sourcePath,
    output_filename: outputFilename
  };
}

export function createCvApiUrl(config: CvConfig): URL {
  const validated = validateCvConfig(config);
  const [owner, repository] = validated.repository.split('/') as [string, string];
  const encodedPath = validated.source_path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const url = new URL(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/contents/${encodedPath}`
  );

  url.searchParams.set('ref', validated.branch);
  return url;
}

export function hasPdfSignature(bytes: Uint8Array): boolean {
  return PDF_SIGNATURE.every((value, index) => bytes[index] === value);
}

async function isUsablePdf(filePath: string): Promise<boolean> {
  let handle: Awaited<ReturnType<typeof open>> | undefined;

  try {
    const metadata = await stat(filePath);
    if (!metadata.isFile() || metadata.size < PDF_SIGNATURE.length) {
      return false;
    }

    handle = await open(filePath, 'r');
    const signature = new Uint8Array(PDF_SIGNATURE.length);
    const { bytesRead } = await handle.read(signature, 0, signature.length, 0);
    return bytesRead === signature.length && hasPdfSignature(signature);
  } catch {
    return false;
  } finally {
    await handle?.close();
  }
}

function safeErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'AbortError' || error.name === 'TimeoutError') {
      return 'The GitHub request timed out.';
    }

    return error.message;
  }

  return 'An unknown download error occurred.';
}

async function downloadCv(
  config: CvConfig,
  fetchImplementation: typeof fetch,
  token: string | undefined,
  timeoutMs: number
): Promise<Uint8Array> {
  const headers = new Headers({
    Accept: 'application/vnd.github.raw+json',
    'User-Agent': 'luciancrainic.github.io-cv-sync',
    'X-GitHub-Api-Version': '2022-11-28'
  });

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetchImplementation(createCvApiUrl(config), {
    headers,
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs)
  });

  if (!response.ok) {
    const rateLimitRemaining = response.headers.get('x-ratelimit-remaining');
    const rateLimitHint =
      response.status === 403 && rateLimitRemaining === '0'
        ? ' The GitHub API rate limit was reached; set GH_TOKEN locally or wait for it to reset.'
        : '';

    throw new Error(
      `GitHub returned ${response.status} ${response.statusText || 'for the CV request'}.${rateLimitHint}`
    );
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!hasPdfSignature(bytes)) {
    throw new Error('GitHub returned content that is not a valid PDF.');
  }

  return bytes;
}

async function writeAtomically(outputPath: string, bytes: Uint8Array): Promise<void> {
  const temporaryPath = `${outputPath}.${process.pid}.tmp`;

  try {
    await writeFile(temporaryPath, bytes, { flag: 'wx' });
    await rename(temporaryPath, outputPath);
  } finally {
    await unlink(temporaryPath).catch(() => undefined);
  }
}

export async function syncCv(
  rawConfig: CvConfig,
  options: SyncCvOptions = {}
): Promise<SyncCvResult> {
  const config = validateCvConfig(rawConfig);
  const projectRoot = options.projectRoot ?? PROJECT_ROOT;
  const outputDirectory = path.join(projectRoot, 'public', 'cv');
  const outputPath = path.join(outputDirectory, config.output_filename);
  const fetchImplementation = options.fetchImplementation ?? fetch;
  const token = options.token ?? process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN;

  await mkdir(outputDirectory, { recursive: true });

  try {
    const bytes = await downloadCv(
      config,
      fetchImplementation,
      token,
      options.timeoutMs ?? DEFAULT_TIMEOUT_MS
    );
    await writeAtomically(outputPath, bytes);
    console.info(
      `[sync:cv] Saved ${config.repository}/${config.source_path} as public/cv/${config.output_filename} (${bytes.byteLength.toLocaleString()} bytes).`
    );
    return { status: 'downloaded', outputPath, bytes: bytes.byteLength };
  } catch (error) {
    if (await isUsablePdf(outputPath)) {
      console.warn(
        `[sync:cv] ${safeErrorMessage(error)} Reusing public/cv/${config.output_filename}.`
      );
      return { status: 'reused', outputPath };
    }

    console.warn(
      `[sync:cv] ${safeErrorMessage(error)} No cached CV is available; the site will use its unavailable-document fallback.`
    );
    return { status: 'unavailable', outputPath };
  }
}

async function main(): Promise<void> {
  const siteConfig = loadSiteConfig();
  await syncCv(siteConfig.cv);
}

const isDirectExecution =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main().catch((error: unknown) => {
    console.error(`[sync:cv] Configuration error: ${safeErrorMessage(error)}`);
    process.exitCode = 1;
  });
}
