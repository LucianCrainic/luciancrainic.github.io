import type { Repository } from '../types/repository';
import type { SiteNavigationItem, SiteView, SiteViewId } from '../types/view';

export interface SiteViewsConfig {
  default: SiteViewId;
  items: SiteView[];
}

export interface RepositoryViewConfig {
  accounts: ReadonlyArray<{ login: string; view?: SiteViewId | undefined }>;
  overrides: Readonly<Record<string, { view?: SiteViewId | undefined }>>;
}

const normalizePath = (pathname: string): string => {
  const [path = '/'] = pathname.split(/[?#]/, 1);
  if (path === '' || path === '/') return '/';
  return path.endsWith('/') ? path.slice(0, -1) : path;
};

const isRootRelative = (href: string): boolean => href.startsWith('/') && !href.startsWith('//');

/**
 * Returns how specifically `href` describes `pathname`: the href length for an exact or
 * nested match, otherwise -1. The root path only matches itself, so `/` never claims
 * every page of the site.
 */
export const pathMatchLength = (pathname: string, href: string): number => {
  if (!isRootRelative(href)) return -1;
  const path = normalizePath(pathname);
  const target = normalizePath(href);
  if (target === '/') return path === '/' ? 1 : -1;
  return path === target || path.startsWith(`${target}/`) ? target.length : -1;
};

/** Picks the navigation item that most specifically matches the current path. */
export const getActiveNavigationHref = (
  pathname: string,
  navigation: readonly SiteNavigationItem[]
): string | undefined => {
  let best: { href: string; length: number } | undefined;
  for (const item of navigation) {
    const length = pathMatchLength(pathname, item.href);
    if (length > (best?.length ?? -1)) best = { href: item.href, length };
  }
  return best?.href;
};

export const getSiteView = (views: SiteViewsConfig, id: SiteViewId): SiteView => {
  const view = views.items.find((item) => item.id === id);
  if (!view) throw new Error(`Site view "${id}" is not configured`);
  return view;
};

/**
 * Resolves which view a page belongs to from the views' own navigation. A page that no
 * view claims, such as the 404 page, belongs to the default view.
 */
export const resolveSiteView = (pathname: string, views: SiteViewsConfig): SiteView => {
  let best: { view: SiteView; length: number } | undefined;
  for (const view of views.items) {
    for (const href of [view.home, ...view.navigation.map((item) => item.href)]) {
      const length = pathMatchLength(pathname, href);
      if (length > (best?.length ?? -1)) best = { view, length };
    }
  }
  return best?.view ?? getSiteView(views, views.default);
};

const lowerKey = (value: string): string => value.toLocaleLowerCase();

/**
 * A repository belongs to the view named by its override, then by its account, then the
 * default view.
 */
export const getRepositoryView = (
  repository: Pick<Repository, 'fullName' | 'accountLogin'>,
  config: RepositoryViewConfig,
  defaultView: SiteViewId
): SiteViewId => {
  const override = Object.entries(config.overrides).find(
    ([fullName]) => lowerKey(fullName) === lowerKey(repository.fullName)
  )?.[1];
  if (override?.view) return override.view;

  const account = config.accounts.find(
    (item) => lowerKey(item.login) === lowerKey(repository.accountLogin)
  );
  return account?.view ?? defaultView;
};

export const filterRepositoriesByView = <T extends Pick<Repository, 'fullName' | 'accountLogin'>>(
  repositories: readonly T[],
  view: SiteViewId,
  config: RepositoryViewConfig,
  defaultView: SiteViewId
): T[] =>
  repositories.filter((repository) => getRepositoryView(repository, config, defaultView) === view);
