/**
 * Browser controller for the Yazi-style repository explorer.
 *
 * The page ships a plain, grouped repository listing, the explorer's frame, and the compact
 * repository records. This script builds the same tree the page was rendered from, draws the
 * three Miller columns (parent, current, preview), handles Yazi's keys and pointer input, and
 * mirrors the location in the URL.
 */
import { readmeLines, repoTomlLines, urlFileLines } from './files';
import {
  isEnterable,
  isSortMode,
  listEntries,
  nextSortMode,
  parseLocation,
  pathSegments,
  resolveDirectory,
  searchEntries,
  type SortMode
} from './listing';
import { buildExplorerTree, type ExplorerEntry, type ExplorerRepository } from './tree';

/** The virtual directory search results are listed in. */
const SEARCH = '\u0000search';

/** How the status bar names a sort mode. */
const sortLabel = (mode: SortMode): string => (mode === 'alphabetical' ? 'a–z' : mode);

const KIND_LABELS: Record<ExplorerEntry['kind'], string> = {
  directory: 'folder',
  repository: 'repository',
  symlink: 'link to repository',
  file: 'file',
  link: 'web link'
};

const dateFormat = new Intl.DateTimeFormat('en', {
  year: 'numeric',
  month: 'short',
  day: 'numeric'
});

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

/** Creates an element with a class and optional text. */
const h = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text?: string
): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
};

/** Scrolls a pane, never the page, so the element stays in view. */
const keepVisible = (pane: HTMLElement, element: HTMLElement | null) => {
  if (!element) return;
  const top = element.offsetTop;
  const bottom = top + element.offsetHeight;
  if (top < pane.scrollTop) pane.scrollTop = top;
  else if (bottom > pane.scrollTop + pane.clientHeight) pane.scrollTop = bottom - pane.clientHeight;
};

export function enhanceExplorer(root: HTMLElement): void {
  const $ = <T extends HTMLElement = HTMLElement>(name: string) =>
    root.querySelector<T>(`[data-yazi-${name}]`);
  const source = $<HTMLScriptElement>('tree');
  const pathNav = $('path');
  const parentPane = $('parent');
  const currentPane = $('current');
  const previewPane = $('preview');
  const search = $<HTMLInputElement>('search');
  const sortButton = $('sort');
  const hiddenButton = $('hidden');
  if (
    root.dataset.yaziReady ||
    !source ||
    !pathNav ||
    !parentPane ||
    !currentPane ||
    !previewPane ||
    !search ||
    !sortButton ||
    !hiddenButton
  ) {
    return;
  }

  const payload = JSON.parse(source.textContent ?? '{}') as {
    root?: string;
    repositories?: ExplorerRepository[];
  };
  if (!payload.root || !Array.isArray(payload.repositories)) return;
  const tree = buildExplorerTree(payload.repositories, payload.root);
  const records = new Map(payload.repositories.map((record) => [record.fullName, record]));
  root.dataset.yaziReady = 'true';

  const tabs = [...root.querySelectorAll<HTMLAnchorElement>('[data-yazi-tab]')];
  const hiddenDefault = root.dataset.hiddenDefault === 'true';
  const status = (name: string, text: string) => {
    const element = $(name);
    if (element) element.textContent = text;
  };

  let directory = '';
  let previousDirectory = '';
  let sort: SortMode = 'natural';
  let showHidden = hiddenDefault;
  let query = '';
  let pendingG = 0;
  let searchTimer: number | undefined;
  const cursors = new Map<string, string>();

  const entry = (id: string | undefined) => (id === undefined ? undefined : tree.entries[id]);
  const list = (id: string) => listEntries(tree, id, { sort, showHidden });
  const listing = (): ExplorerEntry[] =>
    directory === SEARCH ? searchEntries(tree, query, { sort, showHidden }) : list(directory);

  const hoveredIndex = (entries: readonly ExplorerEntry[]): number =>
    entries.length === 0
      ? -1
      : Math.max(
          0,
          entries.findIndex((item) => item.id === cursors.get(directory))
        );
  const hovered = (): ExplorerEntry | undefined => {
    const entries = listing();
    return entries[hoveredIndex(entries)];
  };

  const announce = (message: string) => status('announce', message);
  const icon = (name: string) =>
    root
      .querySelector<HTMLTemplateElement>(`template[data-yazi-icon="${name}"]`)
      ?.content.firstElementChild?.cloneNode(true);

  const row = (item: ExplorerEntry, active: boolean, option = false): HTMLElement => {
    const isRepository = item.kind === 'repository' || item.kind === 'symlink';
    const count = item.kind === 'directory' ? list(item.id).length : 0;
    const element = h('div', 'yazi-row');
    element.dataset.entryId = item.id;
    element.dataset.kind = item.kind;
    if (item.hidden) element.dataset.hidden = 'true';
    if (active) element.dataset.active = 'true';
    if (option) {
      const details = [KIND_LABELS[item.kind]];
      if (item.kind === 'directory') details.push(plural(count, 'item'));
      if (isRepository) {
        if (item.language) details.push(item.language);
        details.push(plural(item.stars ?? 0, 'star'));
        if (item.hidden) details.push('archived');
      }
      element.id = `${root.id}-${item.id.replace(/[^\w-]/g, '_')}`;
      element.setAttribute('role', 'option');
      element.setAttribute('aria-selected', String(active));
      element.setAttribute('aria-label', `${item.name}, ${details.join(', ')}`);
    }
    const iconWrap = h('span', 'yazi-row__icon');
    if (item.languageColor) iconWrap.style.setProperty('--icon-color', item.languageColor);
    const svg = icon(item.icon);
    if (svg) iconWrap.append(svg);
    const meta =
      item.kind === 'directory'
        ? String(count)
        : isRepository
          ? [item.language, item.stars ? `★ ${item.stars}` : ''].filter(Boolean).join('  ')
          : item.kind === 'link'
            ? '↗'
            : item.size;
    element.append(
      iconWrap,
      h('span', 'yazi-row__name', item.name),
      h('span', 'yazi-row__meta', meta)
    );
    return element;
  };

  /** A file preview: its source with line numbers and highlighting, as Yazi shows text. */
  const filePreview = (item: ExplorerEntry): Node | undefined => {
    const record = records.get(item.repository ?? '');
    if (!record) return undefined;
    const [lines, language] =
      item.name === 'README.md'
        ? [readmeLines(record), 'markdown']
        : item.name === 'repo.toml'
          ? [repoTomlLines(record), 'toml']
          : [urlFileLines(item.target ?? ''), 'ini'];
    const file = h('div', 'yazi-file');
    const title = h('p', 'yazi-file__title');
    title.append(h('span', '', item.name), h('span', '', language));
    const code = h('div', 'yazi-source');
    for (const line of lines) {
      const text = h('span');
      for (const token of line) {
        text.append(
          token.kind === 'plain'
            ? token.text
            : h('span', `yazi-token yazi-token--${token.kind}`, token.text)
        );
      }
      const element = h('span', 'yazi-source__line');
      element.append(text);
      code.append(element);
    }
    file.append(title, code);
    if (item.kind === 'link' && item.target) {
      const open = h(
        'a',
        'button button--primary yazi-file__open',
        item.name === 'demo.url' ? 'Open the demo' : 'Open on GitHub'
      );
      open.href = item.target;
      open.target = '_blank';
      open.rel = 'noreferrer';
      open.dataset.yaziOpen = '';
      const arrow = icon('open');
      if (arrow) open.append(arrow);
      file.append(open);
    }
    return file;
  };

  const preview = (item: ExplorerEntry): Node | undefined => {
    if (item.kind === 'file' || item.kind === 'link') return filePreview(item);
    const summary = root.querySelector(`[data-preview-source="${CSS.escape(item.preview ?? '')}"]`);
    const clone = summary?.cloneNode(true) as HTMLElement | undefined;
    clone?.removeAttribute('data-project-card');
    clone?.removeAttribute('data-preview-source');
    return clone;
  };

  const writeUrl = () => {
    const url = new URL(window.location.href);
    ['path', 'q', 'sort', 'hidden'].forEach((key) => url.searchParams.delete(key));
    const item = hovered();
    if (directory === SEARCH) url.searchParams.set('q', query);
    else if (item && item.id !== tree.initial) url.searchParams.set('path', item.id);
    if (sort !== 'natural') url.searchParams.set('sort', sort);
    if (showHidden !== hiddenDefault) url.searchParams.set('hidden', showHidden ? '1' : '0');
    if (url.href !== window.location.href) history.replaceState(history.state, '', url);
  };

  const render = (updateUrl = true) => {
    const searching = directory === SEARCH;
    const entries = listing();
    const index = hoveredIndex(entries);
    const item = entries[index];
    if (item) cursors.set(directory, item.id);

    // Header path: `~/view/folder/…`, each segment a button that goes there.
    const segments = pathSegments(tree, searching ? '' : directory);
    pathNav.replaceChildren(
      ...segments.flatMap((segment, segmentIndex) => {
        const button = h('button', 'yazi-path__segment', segment.name);
        button.type = 'button';
        button.dataset.yaziGo = segment.id;
        if (segmentIndex === segments.length - 1 && !searching) {
          button.setAttribute('aria-current', 'location');
        }
        return segmentIndex === 0 ? [button] : [h('span', 'yazi-path__separator', '/'), button];
      }),
      ...(searching ? [h('span', 'yazi-path__search', `search: ${query}`)] : [])
    );

    // Parent column. Above the view root, `~` holds one folder per site view.
    if (directory === '') {
      parentPane.replaceChildren(
        ...tabs.map((tab) => {
          const element = row(
            {
              id: '',
              name: tab.dataset.yaziTab ?? '',
              kind: 'directory',
              icon: 'folder',
              parent: null,
              children: [],
              hidden: false,
              mode: '',
              size: ''
            },
            tab.getAttribute('aria-current') === 'page'
          );
          element.dataset.yaziHref = tab.getAttribute('href') ?? '';
          return element;
        })
      );
    } else {
      const parent = searching ? '' : (entry(directory)?.parent ?? '');
      parentPane.replaceChildren(
        ...list(parent).map((child) => row(child, child.id === directory))
      );
    }
    keepVisible(parentPane, parentPane.querySelector('[data-active]'));

    // Current column: the listbox.
    currentPane.replaceChildren(
      ...entries.map((child, childIndex) => row(child, childIndex === index, true))
    );
    if (entries.length === 0) {
      currentPane.append(
        h(
          'p',
          'yazi-empty',
          searching ? `No repositories match “${query}”.` : 'This folder is empty.'
        )
      );
    }
    currentPane.setAttribute(
      'aria-label',
      searching ? `Search results for ${query}` : `${segments.map((s) => s.name).join('/')}/`
    );
    const active = currentPane.querySelector<HTMLElement>('[data-active]');
    if (active) currentPane.setAttribute('aria-activedescendant', active.id);
    else currentPane.removeAttribute('aria-activedescendant');
    keepVisible(currentPane, active);

    // Preview column: a folder's listing, a repository summary, or a file.
    previewPane.scrollTop = 0;
    previewPane.dataset.previewKind = item?.kind === 'directory' ? 'listing' : (item?.kind ?? '');
    if (item) previewPane.setAttribute('aria-label', `Preview of ${item.name}`);
    else previewPane.removeAttribute('aria-label');
    if (item?.kind === 'directory') {
      const children = list(item.id);
      previewPane.replaceChildren(...children.map((child) => row(child, false)));
      if (children.length === 0) {
        previewPane.append(
          h(
            'p',
            'yazi-empty',
            showHidden
              ? 'This folder is empty.'
              : 'Only archived repositories live here. Press . to show them.'
          )
        );
      }
    } else {
      const content = item && preview(item);
      previewPane.replaceChildren(...(content ? [content] : []));
    }

    // Status bar.
    const mode = $('mode');
    if (mode) {
      mode.textContent = searching ? 'SEA' : 'NOR';
      mode.dataset.mode = searching ? 'search' : 'normal';
    }
    status('permissions', item?.mode ?? '');
    status('size', item?.size ?? '');
    status('updated', item?.updated ? dateFormat.format(item.updated) : '');
    status(
      'link-target',
      (item?.kind === 'symlink' || item?.kind === 'link') && item.target
        ? `-> ${item.target.replace(/^https?:\/\//, '')}`
        : ''
    );
    status('position', `${index + 1}/${entries.length}`);
    sortButton.textContent = `↓ ${sortLabel(sort)}`;
    sortButton.setAttribute('aria-label', `Sort: ${sortLabel(sort)}. Change sort order`);
    hiddenButton.textContent = `.hidden ${showHidden ? 'on' : 'off'}`;
    hiddenButton.setAttribute('aria-pressed', String(showHidden));
    if (updateUrl) writeUrl();
  };

  const focusList = () => currentPane.focus({ preventScroll: true });

  const moveTo = (index: number) => {
    const entries = listing();
    const target = entries[Math.min(entries.length - 1, Math.max(0, index))];
    if (target) cursors.set(directory, target.id);
    render();
  };
  const move = (delta: number) => moveTo(hoveredIndex(listing()) + delta);

  const clearSearch = () => {
    window.clearTimeout(searchTimer);
    query = '';
    search.value = '';
    if (directory === SEARCH) directory = previousDirectory;
  };

  /** Opens a folder, optionally hovering one of its entries. */
  const openDirectory = (id: string, hover?: string) => {
    clearSearch();
    directory = id;
    if (hover) cursors.set(id, hover);
    render();
  };

  const enter = () => {
    const item = hovered();
    if (isEnterable(item)) openDirectory(resolveDirectory(tree, item!.id));
    else if (item?.kind === 'link') $<HTMLAnchorElement>('open')?.click();
    else if (item) previewPane.focus({ preventScroll: true });
  };

  const leave = () => {
    if (directory === SEARCH) clearSearch();
    else if (directory !== '') {
      const from = directory;
      directory = entry(from)?.parent ?? '';
      cursors.set(directory, from);
    }
    render();
  };

  const runSearch = () => {
    window.clearTimeout(searchTimer);
    if (search.value.trim() === query && (directory === SEARCH) === Boolean(query)) return;
    query = search.value.trim();
    if (!query) {
      clearSearch();
      render();
      return;
    }
    if (directory !== SEARCH) previousDirectory = directory;
    directory = SEARCH;
    cursors.delete(SEARCH);
    render();
    announce(`${plural(listing().length, 'repository', 'repositories')} found`);
  };

  const toggleHidden = () => {
    showHidden = !showHidden;
    // Leave a folder that just became hidden, as Yazi does when its entries disappear.
    while (!showHidden && entry(directory)?.hidden) {
      const from = directory;
      directory = entry(from)?.parent ?? '';
      cursors.set(directory, from);
    }
    render();
    announce(`Archived repositories ${showHidden ? 'shown' : 'hidden'}`);
  };

  const cycleSort = () => {
    sort = nextSortMode(sort);
    render();
    announce(`Sorted by ${sortLabel(sort)}`);
  };

  const focusSearch = () => {
    search.focus();
    search.select();
  };

  const restore = () => {
    const params = new URLSearchParams(window.location.search);
    const requestedSort = params.get('sort');
    sort = isSortMode(requestedSort) ? requestedSort : 'natural';
    showHidden = params.has('hidden') ? params.get('hidden') === '1' : hiddenDefault;
    const location = parseLocation(tree, params.get('path') ?? tree.initial);
    directory = previousDirectory = location?.directory ?? '';
    if (location) {
      cursors.set(location.directory, location.hovered);
      if (entry(location.hovered)?.hidden && !params.has('hidden')) showHidden = true;
    }
    query = search.value = (params.get('q') ?? '').trim();
    if (query) directory = SEARCH;
  };

  const keys: Record<string, () => void> = {
    j: () => move(1),
    ArrowDown: () => move(1),
    k: () => move(-1),
    ArrowUp: () => move(-1),
    l: enter,
    ArrowRight: enter,
    Enter: enter,
    h: leave,
    ArrowLeft: leave,
    Backspace: leave,
    Home: () => moveTo(0),
    G: () => moveTo(Infinity),
    End: () => moveTo(Infinity),
    PageDown: () => move(10),
    PageUp: () => move(-10),
    '.': toggleHidden,
    ',': cycleSort,
    '/': focusSearch,
    s: focusSearch,
    '~': () => openDirectory(''),
    g: () => {
      // `gg` goes to the top, as in Yazi and Vim.
      if (Date.now() - pendingG < 700) {
        pendingG = 0;
        moveTo(0);
      } else pendingG = Date.now();
    }
  };

  /* Keyboard: Yazi's keys on the list; Escape, Enter, and h in the search field and preview. */
  root.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    const { key, target } = event;
    let action: (() => void) | undefined;
    if (target === search) {
      if (key === 'Escape') {
        action = () => {
          clearSearch();
          render();
        };
      }
      // Run a search still waiting on the typing delay before moving into its results.
      else if (key === 'Enter' || key === 'ArrowDown') action = runSearch;
      if (action) {
        action();
        focusList();
      }
    } else if (previewPane.contains(target as Node)) {
      if (key === 'h' || key === 'Escape' || key === 'ArrowLeft') action = focusList;
    } else if (target === currentPane) {
      const tab = /^[1-9]$/.test(key) ? tabs[Number(key) - 1] : undefined;
      action =
        key === 'Escape' && directory === SEARCH
          ? leave
          : tab
            ? () => {
                if (tab.getAttribute('aria-current') !== 'page') tab.click();
              }
            : keys[key];
    }
    if (!action) return;
    event.preventDefault();
    if (target !== search) action();
  });

  /* Pointer: the first click hovers an entry and the second opens it. */
  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const element = target.closest<HTMLElement>('.yazi-row, [data-yazi-go], [data-yazi-key]');
    if (!element) return;
    const id = element.dataset.entryId ?? element.dataset.yaziGo ?? '';
    if (element.dataset.yaziKey) {
      const key = element.dataset.yaziKey;
      if (key === '/') {
        focusSearch();
        return;
      }
      keys[key]?.();
    } else if (element.dataset.yaziGo !== undefined) {
      // A path segment: open it, hovering the folder that was open below it.
      const below = pathSegments(tree, directory).find(
        (segment) => entry(segment.id)?.parent === id
      );
      openDirectory(id, below?.id);
    } else if (currentPane.contains(element)) {
      if (element.dataset.active) enter();
      else moveTo(listing().findIndex((item) => item.id === id));
    } else if (element.dataset.yaziHref !== undefined) {
      if (!element.dataset.active) window.location.assign(element.dataset.yaziHref);
      return;
    } else if (parentPane.contains(element)) {
      openDirectory(entry(id)?.parent ?? '', id);
    } else if (previewPane.contains(element)) {
      const item = hovered();
      if (item) openDirectory(resolveDirectory(tree, item.id), id);
    }
    focusList();
  });

  search.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(runSearch, 120);
  });
  sortButton.addEventListener('click', cycleSort);
  hiddenButton.addEventListener('click', toggleHidden);
  window.addEventListener('popstate', () => {
    restore();
    render(false);
  });

  restore();
  render(false);
}
