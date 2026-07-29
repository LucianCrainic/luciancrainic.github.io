import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { format } from 'prettier';

import { loadSiteConfig } from '../src/lib/config';
import {
  readGitHubCache,
  readRepositoryData,
  syncGitHubRepositories,
  type Repository
} from '../src/lib/github';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const generatedPath = resolve(projectRoot, 'src/generated/repositories.json');
const cachePath = resolve(projectRoot, 'src/generated/.github-cache.json');
const fixturePath = resolve(projectRoot, 'tests/fixtures/repositories.json');

const serialize = (value: unknown): Promise<string> =>
  format(JSON.stringify(value), {
    parser: 'json',
    printWidth: 100,
    trailingComma: 'none'
  });

const writeJsonAtomically = async (path: string, value: unknown): Promise<void> => {
  await mkdir(dirname(path), { recursive: true });
  const temporaryPath = `${path}.${process.pid}.tmp`;
  await writeFile(temporaryPath, await serialize(value), { encoding: 'utf8', mode: 0o600 });
  await rename(temporaryPath, path);
};

const readDataWithoutFailing = async (path: string): Promise<Repository[] | null> => {
  try {
    return await readRepositoryData(path);
  } catch {
    return null;
  }
};

const warningMessage = (error: unknown): string =>
  error instanceof Error ? error.message : 'Unknown synchronization error';

const useFixture = async (): Promise<boolean> => {
  const fixture = await readDataWithoutFailing(fixturePath);
  if (!fixture || fixture.length === 0) {
    return false;
  }

  await writeJsonAtomically(generatedPath, fixture);
  console.warn(
    `[github-sync] GitHub data is unavailable; using the development fixture (${fixture.length} repositories).`
  );
  return true;
};

const main = async (): Promise<void> => {
  const config = loadSiteConfig({ fresh: true });
  const existing = await readDataWithoutFailing(generatedPath);
  const fixtureRequested = process.env.GITHUB_SYNC_USE_FIXTURE === '1';

  if (fixtureRequested) {
    if (!(await useFixture())) {
      throw new Error(`The requested GitHub fixture is missing or invalid: ${fixturePath}`);
    }
    return;
  }

  try {
    const cache = await readGitHubCache(cachePath);
    const token = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN;
    const result = await syncGitHubRepositories(config, {
      cache,
      token,
      signal: AbortSignal.timeout(20_000)
    });

    if (result.repositories.length === 0) {
      throw new Error('GitHub returned no usable repositories after applying site configuration');
    }

    await writeJsonAtomically(generatedPath, result.repositories);
    await writeJsonAtomically(cachePath, result.cache);
    console.info(
      `[github-sync] Wrote ${result.repositories.length} repositories to src/generated/repositories.json.`
    );
  } catch (error) {
    console.warn(`[github-sync] ${warningMessage(error)}`);

    if (existing && existing.length > 0) {
      console.warn(
        `[github-sync] Keeping the previously generated data (${existing.length} repositories).`
      );
      return;
    }

    const development = process.env.NODE_ENV !== 'production';
    if (development && (await useFixture())) {
      return;
    }

    throw new Error(
      'GitHub synchronization failed and no previously generated repository data is available.',
      { cause: error }
    );
  }
};

await main();
