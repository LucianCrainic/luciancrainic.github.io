import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { parse } from 'yaml';

import { siteConfigSchema, type SiteConfig } from '../../config/schema';
import { SiteConfigError } from './errors';

export const DEFAULT_SITE_CONFIG_PATH = resolve(process.cwd(), 'src/config/site.yml');

let cachedDefaultConfig: SiteConfig | undefined;

export const parseSiteConfig = (value: unknown, source = 'site configuration'): SiteConfig => {
  const result = siteConfigSchema.safeParse(value);

  if (!result.success) {
    throw new SiteConfigError(source, 'Invalid site configuration', result.error.issues);
  }

  return result.data;
};

export const parseSiteConfigYaml = (yaml: string, source = 'site configuration'): SiteConfig => {
  let value: unknown;

  try {
    value = parse(yaml);
  } catch (error) {
    const details = error instanceof Error ? `: ${error.message}` : '';
    throw new SiteConfigError(
      source,
      `Unable to parse YAML site configuration${details}`,
      [],
      error
    );
  }

  return parseSiteConfig(value, source);
};

export interface LoadSiteConfigOptions {
  path?: string;
  fresh?: boolean;
}

export const loadSiteConfig = (options: LoadSiteConfigOptions = {}): SiteConfig => {
  const path = options.path ?? DEFAULT_SITE_CONFIG_PATH;
  const shouldUseDefaultCache = path === DEFAULT_SITE_CONFIG_PATH && options.fresh !== true;

  if (shouldUseDefaultCache && cachedDefaultConfig) {
    return cachedDefaultConfig;
  }

  let source: string;
  try {
    source = readFileSync(path, 'utf8');
  } catch (error) {
    throw new SiteConfigError(path, 'Unable to read site configuration', [], error);
  }

  const config = parseSiteConfigYaml(source, path);
  if (shouldUseDefaultCache) {
    cachedDefaultConfig = config;
  }

  return config;
};

export const clearSiteConfigCache = (): void => {
  cachedDefaultConfig = undefined;
};
