/**
 * Keyboard and wiring for the progressive tab sets on About.
 *
 * The markup ships as plain headed sections, readable without JavaScript. `enhanceTabs` turns a
 * container into an ARIA tab set: it adds the roles, keeps one tab in the tab order (roving
 * tabindex), and hides the panels that are not selected.
 */

export type TabKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End';

const TAB_KEYS = new Set<string>([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End'
]);

export const isTabKey = (key: string): key is TabKey => TAB_KEYS.has(key);

/** The index a key moves focus to, wrapping at both ends. */
export function nextTabIndex(current: number, key: TabKey, count: number): number {
  if (count <= 0) return -1;
  switch (key) {
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    case 'ArrowLeft':
    case 'ArrowUp':
      return (current - 1 + count) % count;
    case 'ArrowRight':
    case 'ArrowDown':
      return (current + 1) % count;
  }
}

/**
 * Enhances `root`: its `[data-tab]` buttons control the `[data-tab-panel]` with the same value.
 * The tab marked `data-default` starts selected; otherwise the first one does.
 */
export function enhanceTabs(root: HTMLElement, onSelect?: (id: string) => void): void {
  if (root.dataset.tabsReady === 'true') return;
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[data-tab]')];
  const panels = [...root.querySelectorAll<HTMLElement>('[data-tab-panel]')];
  const list = root.querySelector<HTMLElement>('[data-tab-list]');
  if (!list || tabs.length === 0) return;

  list.setAttribute('role', 'tablist');
  const orientation = list.dataset.orientation ?? 'horizontal';
  list.setAttribute('aria-orientation', orientation);

  const select = (index: number, focus: boolean): void => {
    tabs.forEach((tab, tabIndex) => {
      const selected = tabIndex === index;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    const id = tabs[index]?.dataset.tab ?? '';
    panels.forEach((panel) => {
      panel.hidden = panel.dataset.tabPanel !== id;
    });
    if (focus) tabs[index]?.focus();
    root.dataset.selected = id;
    onSelect?.(id);
  };

  tabs.forEach((tab, index) => {
    const id = tab.dataset.tab ?? '';
    const panel = panels.find((candidate) => candidate.dataset.tabPanel === id);
    tab.setAttribute('role', 'tab');
    /* A list item between the tablist and its tabs would break their ownership. */
    if (tab.parentElement?.tagName === 'LI') tab.parentElement.setAttribute('role', 'presentation');
    tab.id ||= `${root.id || 'tabs'}-tab-${id}`;
    if (panel) {
      panel.id ||= `${root.id || 'tabs'}-panel-${id}`;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', tab.id);
      panel.tabIndex = 0;
      tab.setAttribute('aria-controls', panel.id);
    }
    tab.addEventListener('click', () => select(index, false));
    tab.addEventListener('keydown', (event) => {
      if (!isTabKey(event.key)) return;
      event.preventDefault();
      select(nextTabIndex(index, event.key, tabs.length), true);
    });
  });

  const initial = Math.max(
    0,
    tabs.findIndex((tab) => tab.hasAttribute('data-default'))
  );
  select(initial, false);
  root.dataset.tabsReady = 'true';
}
