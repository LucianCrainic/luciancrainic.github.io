export const SITE_VIEW_IDS = ['work', 'research'] as const;

export type SiteViewId = (typeof SITE_VIEW_IDS)[number];

export interface SiteNavigationItem {
  label: string;
  href: string;
}

export interface SiteView {
  id: SiteViewId;
  label: string;
  description: string;
  home: string;
  navigation: SiteNavigationItem[];
}
