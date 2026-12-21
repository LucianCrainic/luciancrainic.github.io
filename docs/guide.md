# Portfolio engineering guide

A static, configuration-driven portfolio and technical blog for Lucian D. Crainic. The
site connects software testing, test automation, embedded and laboratory work, High
Performance Computing, and LLM inference.

The production site is generated with Astro and deployed to GitHub Pages. GitHub repository
metadata and the CV are synchronized at build time; no token, API request, or persistent
backend is shipped to the browser.

## Architecture

The project keeps authored content, external data, and presentation separate:

- `src/config/site.yml` is the source of truth for public profile data, the Work and
  Research views and their navigation, GitHub accounts, repository presentation, blog
  categories, CV source, social links, media, and theme preferences.
- The site is split into two views. **Work** (the default, at `/`) presents professional
  software testing and engineering; **Research** (at `/research`) collects university work,
  the MSc and BSc theses, HPC research, side projects, and the blog. Views are ordinary static routes; see
  [Work and research views](#work-and-research-views).
- `src/config/schema.ts` and `src/lib/config/` validate the complete YAML document with Zod.
  Invalid configuration stops validation and the production build with a useful error.
- `scripts/sync-github.ts` retrieves public repository metadata at build time, applies YAML
  rules and overrides, and writes normalized data to `src/generated/repositories.json`.
- `scripts/sync-cv.ts` downloads the configured themed PDFs to stable paths under
  `public/cv/`. Valid previous copies are retained when GitHub is temporarily unavailable.
- `content/blog/` is a pinned Git submodule for `LucianCrainic/blogs`. Article sources live
  under `content/blog/posts/<slug>/README.md`; Astro Content Collections validate frontmatter
  and turn the containing folder into a stable article slug.
- Astro renders static HTML for the main routes, RSS feed, sitemap, and metadata. Small
  client-side modules are used only for interactions such as the repository explorer, navigation, theme
  preference, the command palette, and the homepage workspace scene. The scene's three.js
  renderer is a separately budgeted chunk that loads only when the hero approaches the
  viewport and WebGL 2 is available; static posters cover every other case.
- `.github/workflows/deploy.yml` synchronizes data, validates, tests, builds, and deploys the
  static artifact through GitHub Pages.

The two build-time data flows are:

```text
site.yml ──> validation ──> GitHub sync ──> repositories.json ──> Astro pages
    │
    └──────> CV sync ─────> public/cv/<configured filename> ───> /cv

blogs repository ──> pinned submodule ──> content validation ──> article pages + RSS
```

## Technology

- Astro with TypeScript strict mode and static output
- Tailwind CSS through the Tailwind Vite integration, for its theme and Preflight reset only:
  components use scoped CSS, so `global.css` imports Tailwind with `source(none)` and no utility
  classes are generated. Add an `@source` line before relying on a Tailwind utility class.
- Astro Content Collections, Markdown, and MDX
- Zod and YAML for configuration and content validation
- Expressive Code, GitHub-flavored Markdown, and heading anchors
- Local variable fonts and Lucide Astro icons
- Build-time Mermaid rendering with optimized light and dark SVG output
- three.js for the lazily loaded, low-poly pixel-art homepage scene
- Vitest for unit tests
- Playwright and Axe for browser and accessibility tests
- ESLint and Prettier
- pnpm

## Project structure

```text
.
├── .agents/skills/                # Repository-local AI agent workflows
├── .github/
│   ├── readme/                    # Generated light and dark README banners
│   └── workflows/deploy.yml
├── content/blog/                  # Pinned LucianCrainic/blogs submodule
├── docs/guide.md                  # Detailed project documentation
├── public/
│   ├── cv/                        # Build-time CV output
│   ├── images/
│   │   ├── artwork/               # Branded artwork, scene posters, social preview
│   │   ├── placeholders/          # Profile load-failure fallback
│   │   ├── profile/               # Optimized public profile photograph
│   │   ├── projects/
│   │   └── blog/
│   ├── apple-touch-icon.png
│   ├── favicon.svg
│   ├── favicon-16x16.png
│   ├── favicon-32x32.png
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── manifest.webmanifest
│   └── robots.txt
├── scripts/
│   ├── check-performance-budget.ts
│   ├── generate-icons.ts
│   ├── generate-readme.ts
│   ├── generate-scene-posters.ts
│   ├── sync-cv.ts
│   ├── sync-github.ts
│   └── validate-content.ts
├── src/
│   ├── components/
│   │   ├── brand/                 # LDC mark and lockups
│   │   ├── common/                # Section headings and the cross-view link band
│   │   ├── home/                  # Homepage workspace scene shell
│   │   ├── illustrations/         # Theme-aware inline SVG system
│   │   ├── interactions/          # Command palette
│   │   ├── profile/               # Education and skills blocks
│   │   ├── projects/              # Project cards and the Yazi-style repository explorer
│   │   └── research/              # Research home cluster scene and thesis dossiers
│   ├── config/
│   ├── content.config.ts
│   ├── generated/
│   ├── layouts/
│   ├── lib/
│   ├── pages/
│   │   ├── index.astro            # Work view home
│   │   ├── projects.astro         # Work repositories
│   │   ├── about.astro, cv.astro  # Professional profile and CV
│   │   ├── research/              # Research view home and research repositories
│   │   └── blog/                  # Blog index and articles (Research view)
│   ├── styles/
│   └── types/
├── tests/
│   ├── e2e/
│   ├── fixtures/
│   └── unit/
├── AGENTS.md                      # Durable repository guidance for AI agents
├── .env.example
├── astro.config.mjs
├── package.json
├── playwright.config.ts
├── README.md                      # Minimal repository landing page
└── vitest.config.ts
```

## Prerequisites

- Node.js 22.12 or newer
- pnpm 11 or newer
- Git

Corepack can install the pnpm version declared in `package.json`:

```bash
corepack enable
corepack install
pnpm --version
```

Install Playwright's desktop Chromium and mobile WebKit engines before the first type-check, build,
or end-to-end test run. Chromium renders Mermaid fences during static content builds:

```bash
pnpm exec playwright install chromium webkit
```

On a Linux CI image that does not already provide browser dependencies, use
`pnpm exec playwright install --with-deps chromium webkit`.

## Local installation

```bash
git clone --recurse-submodules https://github.com/LucianCrainic/luciancrainic.github.io.git
cd luciancrainic.github.io
pnpm install
cp .env.example .env
pnpm sync
pnpm validate
pnpm dev
```

The development server defaults to `http://localhost:4321`. `GH_TOKEN` is optional for
public data; see [Environment variables](#environment-variables).

For an existing clone made before the blogs repository became a submodule, initialize its pinned
content with:

```bash
git submodule update --init --recursive
```

## Commands

| Command                       | Purpose                                                                |
| ----------------------------- | ---------------------------------------------------------------------- |
| `pnpm dev`                    | Start the Astro development server                                     |
| `pnpm build`                  | Synchronize external data, validate content, and build the static site |
| `pnpm build:site`             | Build Astro without repeating synchronization or validation            |
| `pnpm preview`                | Preview the generated `dist/` directory                                |
| `pnpm sync`                   | Run the GitHub repository and CV synchronization scripts               |
| `pnpm sync:github`            | Refresh normalized GitHub repository data                              |
| `pnpm sync:cv`                | Refresh the configured CV PDF                                          |
| `pnpm validate`               | Validate site configuration, blog content, and generated inputs        |
| `pnpm check:budgets`          | Check built JavaScript, CSS, and HTML against performance budgets      |
| `pnpm generate:scene-posters` | Recapture the workspace and cluster scenes' static posters             |
| `pnpm generate:readme`        | Regenerate the README banners and stack badges                         |
| `pnpm format`                 | Format supported files                                                 |
| `pnpm format:check`           | Check formatting without changing files                                |
| `pnpm lint`                   | Run ESLint                                                             |
| `pnpm typecheck`              | Run Astro and TypeScript checks                                        |
| `pnpm test`                   | Run the Vitest unit suite once                                         |
| `pnpm test:watch`             | Run Vitest in watch mode                                               |
| `pnpm test:e2e`               | Run Playwright at desktop and mobile viewports                         |
| `pnpm test:e2e:ui`            | Open the Playwright test UI                                            |

Pass `--content-dir` when validating another checkout of the blogs repository directly:

```bash
pnpm validate -- --content-dir ../blogs/posts
```

For the full local quality gate:

```bash
pnpm validate
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build:site
```

Tests use fixtures and local generated data; they do not depend on the live GitHub API.

### Performance budgets

`pnpm build:site` runs a small static-asset budget check after Astro finishes. The initial
limits are deliberately conservative for a content-heavy static portfolio:

- Initial client JavaScript: 40 KB
- Deferred 3D scene JavaScript (`workspace-scene-renderer.*.js`,
  `cluster-scene-renderer.*.js`, and the `pixel-scene.*.js` chunk they share): 600 KB
  uncompressed, roughly 140 KB gzipped. `manualChunks` in `astro.config.mjs` names that shared
  chunk: it holds three.js and `src/lib/pixel-scene/`, so keep browser code that runs before
  a renderer loads out of that folder (shared shell helpers live in `src/lib/scene-shell.ts`).
- Total emitted CSS: 176 KB (the Work home's demo, fetch, and git-graph sections, and About's
  career, toolbox, tools, and research-bridge sections)
- Largest generated HTML document: 180 KB
- Largest inline client script: 32 KB

Run `pnpm check:budgets` after a build when adding a client-side dependency or a large
configuration-driven dataset. Only chunks listed in `DEFERRED_CHUNK_PREFIXES` in
`scripts/check-performance-budget.ts` are excluded from the initial budget; add a prefix there
only for code that is imported dynamically after the page is interactive. The initial budget
totals every non-deferred chunk on the site, so renderer-only helpers belong in the deferred
modules rather than in a scene's timeline, which its shell loads up front. Font, CV, and
authored media files are tracked separately because their sizes depend on the configured
content.

## Environment variables

Copy `.env.example` to `.env` for local use:

```dotenv
GH_TOKEN=
```

`GH_TOKEN` is optional. Without it, public GitHub requests use the lower unauthenticated API
limit and the synchronizers fall back to usable generated or cached data when possible. A
fine-grained token with read-only access to the required public repositories is sufficient.

For deterministic local work without a network request, set `GITHUB_SYNC_USE_FIXTURE=1`
before `pnpm sync:github`. This development escape hatch copies
`tests/fixtures/repositories.json` into the generated repository file. The deployment
workflow sets `NODE_ENV=production` and does not use fixture fallback.

Important security rules:

- Never commit `.env`.
- Never prefix the token with `PUBLIC_`.
- Never put the token in `site.yml`, Markdown, browser code, or a generated JSON file.
- The deployment workflow receives GitHub's ephemeral repository token as `GH_TOKEN`; no
  personal token is required for the configured public sources.
- GitHub's repository token cannot read an unrelated private repository. If a future data
  source is private, use a narrowly scoped repository secret and review its permissions.

## Site configuration

Edit `src/config/site.yml`. Keep field names and value shapes aligned with
`src/config/schema.ts`, then run:

```bash
pnpm validate
```

The YAML file controls:

- Site title, description, canonical URL, and language
- Formal name, display name, initials, role, location, and public profile copy
- Structured experience, Work home focus areas, education, skills, highlights, languages, and
  interests
- The Work and Research views, their home pages, and their navigation
- Social/contact links
- GitHub accounts, repository visibility, exclusions, featured repositories, and overrides
- Blog category labels
- CV repository, branch, source path, and output filename
- Profile, hero, project, blog, and social media paths and alternative text
- Default theme, density, radius, and motion preference

Only add professional claims, profile links, or contact details that have been reviewed for
public release. The schema validates shape and consistency, not whether a claim is suitable
to publish.

### Work and research views

The site has two views. Each owns a home page and its own primary navigation:

| View     | Home        | Pages                                        | Content                                                      |
| -------- | ----------- | -------------------------------------------- | ------------------------------------------------------------ |
| Work     | `/`         | `/`, `/about`, `/projects`, `/cv`            | Current role, career path, tools built, CV skills, CV        |
| Research | `/research` | `/research`, `/research/projects`, `/blog/*` | Current research, education, theses, research projects, blog |

Work is the default view, so the site opens on it. Next to the wordmark, the header shows the
current view as a git-style branch chip (for example `work ▾`). It opens a small `git branch`
listing of both views with their descriptions, and its command line previews
`git checkout <view>` for the hovered or focused branch. The chip is a native `<details>`
disclosure, so it works without JavaScript; the header script adds Escape, arrow-key,
outside-click, and focus-out handling. Below 54rem, where the menu button replaces the
desktop navigation, the chip is hidden and the mobile menu opens with the same `git branch`
listing (current branch marked `*`, with the same checkout preview). The chip stays visible
on small screens only when scripting is unavailable (`@media (scripting: enabled)`), because
the mobile menu is a script-opened dialog. The footer lists both views, the command palette offers
"Switch to … view" commands, and each view's home ends with a band linking to the other
view.

Views are configured under `views` in `site.yml`:

```yaml
views:
  default: work
  items:
    - id: work
      label: Work
      description: Professional software testing, test automation, and engineering.
      home: /
      navigation:
        - label: Home
          href: /
        - label: Projects
          href: /projects
    - id: research
      label: Research
      description: University studies, HPC research, side projects, and writing.
      home: /research
      navigation:
        - label: Overview
          href: /research
        - label: Blog
          href: /blog
```

The schema requires exactly the `work` and `research` views, requires the default view to
use `/` as its home, requires every view's navigation to include its home, and rejects a
destination claimed by both views.

**How a page finds its view.** `BaseLayout` calls `resolveSiteView` from `src/lib/views.ts`.
The page belongs to the view whose navigation link most specifically matches its path, so
`/blog/<slug>` belongs to Research through `/blog`, and `/research/projects` beats
`/research`. `/` matches only itself. Unclaimed pages, such as the 404 page, use the default
view. A page can force a view with `<BaseLayout view="research">`. The resolved view is
exposed as `html[data-view]` and `[data-site-header][data-current-view]`.

**Add a page to a view.** Create the route, then add a navigation item for it to the view
that should own it. Nested pages under that path follow automatically.

**Assign repositories.** A repository's view comes from its override's `view`, then its
GitHub account's `view`, then `views.default`. `LucianCrainic` defaults to Work and
`struggling-student` to Research; overrides move individual repositories across:

```yaml
github:
  accounts:
    - login: LucianCrainic
      view: work
  repositories:
    overrides:
      LucianCrainic/MSc-Thesis:
        view: research
```

The assignment happens at render time in `src/lib/github/view-repositories.ts`, so changing
a view does not require `pnpm sync:github`. Each view's home shows its featured repositories
in the configured featured order, and `/projects` and `/research/projects` list only their
own view's repositories.

**Work home sections.** Below the hero, the Work home presents the current role through
three terminal idioms, all rendered statically:

- **Focus areas** (`focus_areas`) are three panes (`FocusSession.astro`), each with a title,
  a `tagline` (the one-line message), a `description`, a short illustrative `demo`, and
  technology chips. Panes are not links. `demo.kind` picks the window
  (`src/components/home/demos/`):
  - `robot`: a VS Code-style tab showing `file` in full, with `source` highlighted at build
    time by `src/lib/robot-highlight.ts`. Its Play button runs the first test in the terminal
    panel through to `| PASS |`. The schema requires a `*** Test Cases ***` or `*** Tasks ***`
    section.
  - `log`: a terminal running `command` that streams `lines` (`level` is `debug`, `info`,
    `warn`, or `error`) with generated timestamps.
  - `pipeline`: a GitLab-style pipeline graph for the branch `ref`. `stages` run in order and
    the jobs of a stage run in parallel, each moving from pending to running to passed.

  Timelines come from `src/lib/focus-demo.ts` and reach CSS as `--at` and `--for` seconds.
  The `<focus-demo>` element arms each demo paused. The log and pipeline play once when half
  visible and replay from their title-bar button; the Robot demo (`data-autoplay="false"`)
  waits for its Play button. Without JavaScript, or with reduced motion,
  demos are never armed: they show the finished run and hide the replay button. Each window
  is a `role="img"` with a generated description.

  ```yaml
  focus_areas:
    - id: automate
      title: Automate
      tagline: Every change, verified in parallel.
      description: CI/CD pipelines that run test suites in parallel …
      demo:
        kind: pipeline
        ref: develop
        stages:
          - name: build
            jobs: [image]
          - name: test
            jobs: [bit, esm, elint]
      technologies: [GitLab CI/CD, Docker, Kubernetes]
  ```

- **Current role** renders the current `experience` entry as a fetch-tool panel
  (`RoleFetch.astro`): role, host, start month, the first four abbreviations as systems,
  standards, the technology stack with brand marks, and the current `education` entry linked
  to the Research home.
- **Open source** draws the Work view's `open-source` highlight as a `git log --graph`
  (`EcosystemGraph.astro`). An optional `upstream` (`repository`, `description`) sits on the
  trunk with a link to the highlight's own `repository` fork, each `ecosystem` repository is a
  branch commit described by its synchronized GitHub metadata (so it must be visible in the
  Work view), and each `details` entry is a tagged community commit. An `ecosystem` entry can
  also be an authored tool (`id`, `title`, `description`,
  `status: planned | restarting | secret`, `technologies`) for work whose repository is not
  public yet: it is drawn as a dashed branch with its status and no link, so a deleted or
  unreleased repository never becomes a dead link. A `secret` tool shows a redaction bar in
  place of its title (the title stays for screen readers) and reads "coming soon".

```yaml
highlights:
  - id: robot-framework
    kind: open-source
    repository: LucianCrainic/robotframework
    upstream:
      repository: robotframework/robotframework
      description: The core open-source automation framework …
    ecosystem:
      - LucianCrainic/robotrun
      - id: unannounced
        title: Unannounced
        description: Something new for Robot Framework. More soon.
        status: secret
```

**Technology marks.** `src/lib/tech-icons.ts` vendors the few brand marks the site uses
(Python, C++, Robot Framework, GitLab, Docker, Kubernetes, GitHub, Next.js, TypeScript) from
Simple Icons, which is CC0, so no icon dependency is needed. `TechIcon.astro` resolves a
label or GitHub topic (`C++`, `GitLab CI/CD`, `nextjs`) to a mark, falls back to a Lucide
glyph for practices such as "Test plans", and renders nothing otherwise. Marks are tinted
with their brand colour, lifted toward the text colour in the dark theme; near-black marks
follow the text colour. The hero intro marks each technology of the current role inline. To
add a mark, copy its path and hex from the Simple Icons package and add its aliases.

**Assign profile content.** Each `highlights` entry needs `view: work` or `view: research`;
the pages currently render only `work` highlights (on the Work home and About), while
`research` highlights stay in the configuration for the CV and future use. Skill groups with
`context: cv` appear on About. The Research home's `#SBATCH` job card takes its tools from
the current degree's `thesis.tools`, not from skill groups. Education (with its selected courses) and the research copy (`profile.research_headline`,
`profile.research_intro`) appear on the Research home; `profile.research_summary`
introduces About's research bridge. Languages and interests appear on About only.
`profile.homepage_headline` and `profile.homepage_intro` stay professional.

**Theses.** Each `education` entry's `thesis` feeds the education timeline and a thesis
dossier in the Research home's "Selected Research Work" section, master first. Besides
`title`, `area`, and `repository`, a thesis takes an optional `summary` (one or two
sentences; the synchronized repository description is the fallback) and up to six
`keywords`. A dossier whose `repository` matches a synchronized research repository also
shows that repository's language, license, and stars:

```yaml
education:
  - id: computer-science-msc
    thesis:
      title: LLM Inference on CPUs with High-Bandwidth Memory
      area: High Performance Computing
      repository: https://github.com/LucianCrainic/MSc-Thesis
      summary: >
        Benchmarks LLM inference workloads across GPU systems and CPUs with …
      keywords:
        - LLM inference
        - High-Bandwidth Memory
```

The section ends with a link to `/research/projects`, which lists every research
repository.

**Courses.** The Research home's education section pairs each degree with a curated course
selection, printed like Lmod's `module avail` output: one `/msc/<track>` path per track,
with `(L)` ("loaded") marking a course in progress. List only the courses worth
highlighting, not the transcript: grades stay out of the site. Each track holds up to six
courses, a degree up to four tracks, and every `courses_in_progress` entry must name a listed
course:

```yaml
education:
  - id: computer-science-msc
    courses:
      - track: Systems and HPC
        courses:
          - High Performance Computing
          - Advanced Architectures
    courses_in_progress:
      - Advanced Architectures
```

Each degree's thesis line links to its dossier (`#thesis-<education id>`). The current
research job card ends with one `module load` line built from the current degree's
`thesis.tools` (up to five, shown in lowercase like Lmod module names).

### About page

About (`src/pages/about.astro`) is a set of short, interactive sections rather than one long
read, joined by a sticky on-page navigation: a numbered stepper whose bars sit on one line
and fill as each section scrolls past 40% of the viewport, with the section under that line
marked `aria-current="location"`. Every section is
complete without JavaScript: tab sets render all their panels, filters render every tool, and
charts render at full length. `src/lib/tabs.ts` upgrades the tab sets to ARIA tabs with arrow,
Home, and End keys; `src/lib/career.ts` derives everything numeric from configuration.

- **Hero** — the current role, the bio, a View my CV call to action, and contact links. The
  page has no closing CV band; it ends with the research bridge.
- **Career** (`CareerPath.astro`, anchor `#experience`) — one tab per `experience` entry,
  oldest to newest, with the current role selected. A panel shows the summary, `metrics`,
  `improvements` as before → after, `responsibilities` folded into a disclosure, and
  technologies, `practices`, and `standards`. Improvements that share an `id` across roles and
  set `before_hours`/`after_hours` become one log-scale trajectory chart below the panels.
- **Toolbox** (`Toolbox.astro`) — the `context: cv` skill groups; the role filter highlights
  the tools a role lists in its technologies, practices, or standards.
- **Beyond the daily brief** (`SideTools.astro`) — two-column cards for the tools built and
  published: each synchronized `ecosystem` repository, then `project` highlights with their
  `roadmap` (`shipped`, `next`, `later`) and extra `links`. Authored ecosystem entries and the
  `upstream` contribution stay on the Work home's graph only. Each card can draw an
  illustrative preview chosen by tool id in `PREVIEWS` (`runner`, `json`); previews are
  decorative, play once in view, and rest finished without JavaScript or with reduced
  motion. Add an entry there when a new tool needs a preview.
- **Languages and life** (`LanguagesLife.astro`) — languages on a CEFR scale and interests.
- **Research bridge** (`ResearchBridge.astro`) — a split view from the Work side to the
  research view, its projects, and the latest blog post.

Experience entries carry these optional fields in addition to the required ones:

```yaml
experience:
  - id: elt-group-sdet
    role: Software Development Engineer in Test
    team: ESM System # product line, team, or focus shown under the role
    practices: [Test automation] # ways of working that are not tools
    metrics: # up to four headline numbers
      - value: 12×
        label: faster full regression
    improvements:
      - id: full-regression # shared ids across roles form one trajectory
        subject: Full regression, 1,000+ tests
        before: 24 hours
        after: under 2 hours
        before_hours: 24 # optional; set both, only for honest wall-clock times
        after_hours: 2
```

### Repository explorer

`/projects` and `/research/projects` present their view's repositories as a file manager
modelled on [Yazi](https://yazi-rs.github.io/), the terminal file manager. The page is
`ProjectDirectory.astro`; the explorer is `RepositoryExplorer.astro`.

**Hero.** Beside the title, `ProjectDirectory.astro` shows a terminal-styled summary of the
view: repository and account counts, a GitHub-style language bar with a legend counting
repositories per language, and the latest sync date. Under the explorer, an info card credits
Yazi and links its [documentation](https://yazi-rs.github.io/) and
[repository](https://github.com/sxyazi/yazi).

**File system.** `src/lib/explorer/tree.ts` turns the view's repositories into a small tree at
build time:

```text
~/work/
├── featured/                   # symlinks to the configured featured repositories
│   └── robotrun -> testing-automation/robotrun
├── testing-automation/         # one folder per repository category
│   └── robotrun/               # one folder per repository
│       ├── README.md           # title, description, topics, and links
│       ├── repo.toml           # synchronized metadata: language, stars, license, dates
│       ├── github.url          # Internet Shortcut to the repository
│       └── demo.url            # only when the repository has a demo URL
└── …
```

Archived repositories are the tree's hidden entries, and a category holding only archived
work is hidden too. `github.repositories.archived_default_visible` sets whether they show on
load. Repository folder icons take the GitHub language colour from
`src/lib/github/language-colors.ts`. Every value comes from `src/generated/repositories.json`
and `site.yml`, so the explorer needs no extra configuration.

**Columns.** Like Yazi, the explorer shows the parent folder, the current folder, and a
preview of the hovered entry. The preview lists a folder's contents, shows a repository's
summary (`RepositoryPreview.astro`), or shows a file with line numbers and syntax
highlighting (`RepositoryFiles.astro`, built from `src/lib/explorer/files.ts`). The header
shows the path as clickable segments, a search field, and one tab per view (`1 work`,
`2 research`). The status bar shows the mode, permissions, size, update date, symlink or link
target, sort order, hidden toggle, and position. Below 48rem, the parent column is hidden and
the preview sits under the current folder.

**Keys.** The current-folder list is an ARIA listbox. It answers these keys:

| Key                        | Action                                                |
| -------------------------- | ----------------------------------------------------- |
| `j` / `k`, arrow keys      | Move down or up                                       |
| `l`, `→`, `Enter`          | Open a folder or follow a symlink; open a `.url` link |
| `h`, `←`, `Backspace`      | Go to the parent folder                               |
| `gg` / `G`, `Home` / `End` | First or last entry                                   |
| `PageUp` / `PageDown`      | Move ten entries                                      |
| `/` or `s`                 | Search all repositories in the view                   |
| `Esc`                      | Leave search                                          |
| `.`                        | Show or hide archived repositories                    |
| `,`                        | Cycle sort: natural, modified, a–z, stars             |
| `~`                        | Go to the view root                                   |
| `1`, `2`                   | Switch to the work or research explorer               |

With a pointer, the first click on an entry hovers it and the second opens it. Clicking an
entry in the parent column or the preview moves there. The key hints under the status bar
are buttons for touch screens. The natural sort puts featured repositories first, in the
configured featured order, then the most recently pushed.

**Location in the URL.** The explorer mirrors its state with `history.replaceState`, so a
location can be shared: `?path=` names the hovered entry (for example
`?path=testing-automation/robotrun/README.md`), `?q=` a search, `?sort=` a non-natural order,
and `?hidden=` a hidden-entry setting that differs from the configured default.

**Without JavaScript.** The section renders every repository as a `RepositoryPreview` grouped
by category. A synchronous inline script at the top of the section marks it for the explorer
before the first paint, so the listing is hidden and the explorer frame shown without a
flash. The listing stays in the page as the source the explorer clones repository previews
from. The listing and navigation rules live in `src/lib/explorer/listing.ts`, shared by the
browser controller (`src/lib/explorer/client.ts`) and `tests/unit/explorer.test.ts`. Browser
behavior is covered by `tests/e2e/projects.spec.ts`.

### Add or remove a GitHub account

Add an account under `github.accounts`:

```yaml
github:
  accounts:
    - login: LucianCrainic
      type: user
      label: Personal
      enabled: true
    - login: example-organization
      type: organization
      label: Academic
      enabled: true
```

Use the GitHub login exactly. `type` is `user` or `organization`; `label` is the public
explorer label. Set `enabled: false` to temporarily stop synchronizing an account without
deleting its configuration. Remove the whole item when it is no longer needed.

After any account change:

```bash
pnpm sync:github
pnpm validate
```

### Feature, hide, or exclude a repository

Feature a repository by adding its full `owner/repository` name:

```yaml
github:
  repositories:
    featured:
      - LucianCrainic/MSc-Thesis
```

Use an override's `featured_order` to set explicit order among featured cards. Lower values
come first.

Hide a synchronized repository without losing all of its normalized metadata:

```yaml
github:
  repositories:
    overrides:
      LucianCrainic/example:
        hidden: true
```

Exclude a repository from the synchronized collection entirely:

```yaml
github:
  repositories:
    exclude:
      - LucianCrainic/example
```

Use `hidden` for a presentation choice and `exclude` when the repository should not be part
of generated site data.

### Add repository overrides

YAML overrides take precedence over fetched or inferred values:

```yaml
github:
  repositories:
    overrides:
      LucianCrainic/MSc-Thesis:
        title: MSc Thesis
        description: >
          Benchmarking LLM inference workloads across GPU systems and CPUs with
          High-Bandwidth Memory.
        category: high-performance-computing
        featured_order: 1
        tags:
          - HPC
          - LLM
          - Benchmarking
        icon: cpu
        accent: violet
        image: /images/projects/msc-thesis.webp
        image_alt: Performance benchmark results from the MSc thesis project
        demo_url: ''
        hidden: false
```

Do not use an override to make an unsupported technical claim. Prefer the repository's own
description unless a precise, reviewed description is available.

### Add project screenshots

1. Add an optimized AVIF, WebP, PNG, JPEG, or SVG file to `public/images/projects/`.
2. Add its root-relative `image` path in the repository override.
3. Add descriptive `image_alt` text that explains what the screenshot communicates.
4. Run `pnpm validate` and rebuild.

Project images are optional. Compact cards and metadata-first layouts remain complete
without one. The synchronizer never scrapes README images or GitHub social previews.
The Research home's Selected Research Work section renders up to six featured repositories from
the research view as compact icon-led cards; it does not render repository screenshots or the
shared fallback artwork. The Work home has no featured-project section: its hero links to
`/projects`, and RobotRun and JSONBro appear on About. The configured featured list is the
deterministic order on the Research home and on `/projects`.

To change the branded large-preview fallback, update
`public/images/artwork/project-category.svg` or point `media.default_project.src` and
`media.default_project.alt` at another reviewed asset.

## Writing blog posts

Author and review posts in `LucianCrainic/blogs`, not in the portfolio checkout. Each post lives in
its own folder and uses `README.md` or `README.mdx`:

```text
posts/
└── understanding-inference/
    ├── README.md
    ├── cover.webp
    └── memory-path.svg
```

Start `README.md` with validated frontmatter:

```markdown
---
title: 'Understanding LLM Inference Bottlenecks'
description: 'An introduction to the compute and memory constraints of LLM inference.'
published: 2026-07-29
updated: 2026-07-29
category: passion
tags:
  - llm
  - inference
  - hpc
draft: false
featured: true
cover: './cover.webp'
cover_alt: 'Abstract diagram of memory movement during LLM inference'
---

# Understanding LLM Inference Bottlenecks

Article content begins here.
```

The folder name becomes the slug unless an optional valid `slug` is present in frontmatter.
Use lowercase letters, numbers, and single hyphens. Slugs must be unique. Dates use
`YYYY-MM-DD`; an `updated` date cannot precede `published`.

### Blog categories and tags

The initial categories are `work`, `personal`, and `passion`. Their public labels and
descriptions live under `blog.categories` in `site.yml`. Frontmatter must use one of the
validated IDs.

On `/blog`, each category is a tile with its article count. Tiles with articles link to
`/blog?category=<id>`; with JavaScript, a click sets the filter in place, marks the tile with
`aria-current`, and a second click clears it. Empty categories render as dimmed, unlinked
tiles. Articles share one multi-row, multi-column grid (`.blog-grid`, a `blog-grid`
container): the first `featured: true` post leads and, once the grid is at least 46rem wide,
spans two columns with its artwork beside the text. The grid ends with a "More notes are on
the way" tile that links the RSS feed and the six most used tags, which filter the same way.
The Research home's "Latest notes" section (`src/components/research/NoteCache.astro`) shows
the three newest published notes as a CPU cache hierarchy:

- The newest note is the large L1 line, with its cover or the default artwork.
- The next two are compact L2 and L3 lines.
- A dashed "main memory" tile links `/blog`.

A tier with no note yet renders as a dashed, decorative "invalid" line, so the layout keeps its
shape while there are fewer than three posts. Hovering a note lights its cache-line cells in
order, except under reduced motion.

Tags are lowercase URL-safe values such as `test-automation`, `hpc`, or `llm-inference`.
Use one to twelve unique tags. Tags do not need a separate registry.

### Drafts

Set `draft: true` while writing. Drafts are available to the development content workflow
but are excluded from production pages, navigation, related-post results, sitemap entries,
and RSS.

The blogs repository runs compatibility validation on pull requests and pushes to `main` by
checking out the portfolio validator and passing its local `posts/` directory through
`--content-dir`. Duplicate slugs, missing required metadata, unknown categories, invalid dates,
invalid image metadata, and Mermaid diagrams without accessible titles or descriptions fail with
the affected content path.

### Blog images and covers

Keep article-specific images beside the article and reference them relatively:

```markdown
![Memory bandwidth result across tested configurations](./bandwidth-results.webp)
```

Every meaningful Markdown image needs descriptive alternative text. Do not use the filename
as alternative text. Use an empty alternative text value only when an image is genuinely
decorative and adds no information.

Cover images are optional. When a post has a cover:

```yaml
cover: './cover.webp'
cover_alt: 'Benchmark trace comparing memory-bound inference runs'
```

`cover_alt` is required whenever `cover` is present and is rejected without a cover. For
posts without a custom cover, image-based layouts may use
`public/images/artwork/blog-default.svg`; compact article lists may omit media.

### Rich blog content and repository skills

The repository includes focused skills under `.agents/skills/` for repeatable authoring work:

| Skill                  | Purpose                                                      |
| ---------------------- | ------------------------------------------------------------ |
| `$init-blog-post`      | Create a valid unpublished article folder and frontmatter    |
| `$add-blog-code-block` | Add highlighted, responsive technical examples               |
| `$add-blog-svg`        | Create a local accessible, theme-aware static SVG            |
| `$add-blog-animation`  | Create a finite SVG animation with a reduced-motion fallback |
| `$add-blog-mermaid`    | Add an accessible build-rendered Mermaid diagram             |
| `$release-portfolio`   | Release portfolio software or publish pinned blog content    |

GitHub-style alerts render as labeled, theme-aware callouts. Supported labels are `NOTE`, `TIP`,
`IMPORTANT`, `WARNING`, and `CAUTION`:

```markdown
> [!TIP]
> Lead with the claim a reader should remember.
```

Normal code uses a fenced block with an exact language. Expressive Code owns highlighting, file
titles, responsive overflow, and copy behavior:

````markdown
```ts title="src/example.ts"
export const double = (value: number) => value * 2;
```
````

Keep static and animated SVGs beside the article. Provide Markdown alternative text, direct-view
`<title>` and `<desc>` elements, a `viewBox`, light and dark palettes, and a forced-color fallback.
Animations must be finite and become complete static illustrations under `prefers-reduced-motion`.
Opt into the renderer-owned replay control with the exact image title `"replayable-animation"`:

```markdown
![A cache signal moves to the decoder](./cache-signal.svg 'replayable-animation')
```

The host page reloads the isolated SVG when replay is requested. It hides the control when reduced
motion is preferred; article Markdown and SVG assets do not ship their own interaction scripts.

Author Mermaid directly in Markdown. Both accessibility fields are required:

````markdown
```mermaid
flowchart LR
  accTitle: Blog release path
  accDescr: A draft is validated before the portfolio pins and releases it.
  Draft --> Validate --> Pin --> Release
```
````

`rehype-mermaid` renders responsive light and dark SVG data images during the build, and SVGO
minifies them before HTML is emitted. The article renderer follows the site's resolved theme,
including an explicit theme override, when choosing the static variant. Use concise top-to-bottom
layouts for long flows. Semantic `classDef` colors are allowed when they include explicit,
high-contrast fill, stroke, and text colors that work on both surfaces. No Mermaid runtime or CDN
request reaches the browser.

### Publishing blog changes

Merging a blogs pull request does not deploy the portfolio. After the desired content commit is on
the blogs repository's `main` branch, update and review the pinned submodule commit:

```bash
git submodule update --remote content/blog
git -C content/blog log -1 --oneline
git add content/blog
```

Commit the pointer update in the portfolio, run the full quality gate, and publish it through the
normal portfolio release tag. This preserves a reproducible mapping between each portfolio release
and the exact blog revision it contains. Article Markdown, media, and history remain in the blogs
repository; generated article HTML and media are still included in the GitHub Pages artifact.
Use `$release-portfolio` when Codex should execute and monitor this complete sequence.

## CV workflow

The CV source is configured in `site.yml`:

```yaml
cv:
  repository: LucianCrainic/curriculumvitae
  branch: main
  themes:
    light:
      source_path: output/pdf/Lucian-Crainic-CV-light.pdf
      output_filename: Lucian-Crainic-CV-light.pdf
    dark:
      source_path: output/pdf/Lucian-Crainic-CV-dark.pdf
      output_filename: Lucian-Crainic-CV-dark.pdf
```

Change these fields to update either source or stable public filename, then run:

```bash
pnpm sync:cv
```

The script:

1. Validates the repository and both theme-specific source paths and output filenames.
2. Requests both files from GitHub's Contents API in parallel at build time.
3. Verifies each `%PDF-` file signature.
4. Writes each PDF atomically to `public/cv/<output_filename>`.
5. Reuses either valid existing themed PDF independently if its request fails.
6. Leaves the site free to show its unavailable-document fallback when no source or cached
   PDF is usable.

Authentication is sent only in the server-side request header and is never placed in the
URL, logs, public directory, or browser output.

The `/cv` page lists the synchronized PDFs in the hero as a terminal-style `ls -lh ~/cv` panel:
one row per available theme with its filename, size, an open link, and a download link, followed
by the source repository and branch and the date of the newest local copy. The row whose PDF the
embedded preview shows is highlighted with an "in preview" marker. It follows the site theme with
CSS alone, so switching theme moves the highlight and the preview together. When only one PDF is
available, that row is always highlighted. Below the hero, the preview window embeds the PDF on
wide screens; small screens get a card that opens it in a new tab instead.

## Replacing profile and site media

### Profile image

1. Add an AVIF, WebP, PNG, JPEG, or SVG image to `public/images/profile/`.
2. Change `media.profile.src` in `src/config/site.yml`.
3. Replace `media.profile.alt` with a concise description of the real image.
4. Run `pnpm validate` and rebuild.

The configured profile media is used until page-specific media is intentionally added. Do
not replace it with a fictional or stock portrait.

### Hero and default artwork

The homepage hero uses `src/components/home/WorkspaceScene.astro`, a low-poly, pixel-art
three.js diorama of Lucian writing and running software tests at a standing desk. It has no
card: the transparent canvas sits directly on the page's dot-grid background. Visitors switch
between the home room (with the two cats) and the office in three ways:

- the transparent, centred tmux-style status line under the prompt, where each room is a
  window (`[1] home`, `[2] office`); the active window's index is amber and its name bold.
  Click a window, or in the prompt press Ctrl+B followed by `1`/`2`, `n`/`p`, or `l` (last
  window), as in tmux. While Ctrl+B waits for a key, the other window indices light up;
- the Starship-style terminal prompt under the scene. Its first line shows the user, the
  current directory (`~/home` or `~/office`), the git branch (the page's site view, passed as
  the component's `branch` prop), and the Python version with the `robotframework` virtualenv
  (`WORKSPACE_PROMPT` in `src/lib/workspace-scene/timeline.ts`). The `❯` line accepts `cd home`,
  `cd office`, `cd -`, `ls`, `pwd`, `help`, and `clear`, parsed by `runWorkspaceCommand`.
  Output briefly replaces the status line, like a tmux message, and an error turns `❯`
  red until the next successful command;
- a horizontal drag or touch swipe across the scene, or a horizontal trackpad scroll. Vertical
  scrolling is never captured, so the page still scrolls normally over the scene.

`?workspace=office` deep-links to the office. Four static posters,
`workspace-{home,office}-{light,dark}.webp` in `public/images/artwork/`, are captured from
the real renderer, and `media.hero` points at the light home poster for non-interactive
contexts. The Work home ends with a band that links to the Research home.

The Research home's hero uses `src/components/research/ClusterScene.astro`, a sibling
pixel-art scene that zooms through three levels of an HPC system: the machine room
(`cluster`), the inside of one compute node (`node`), and one CPU package (`package`). It
shares the poster, prompt, and tmux chrome in `src/styles/pixel-scene.css` with the
workspace scene, and is driven the same three ways:

- the tmux windows `[1] cluster`, `[2] node`, `[3] package`, with the same Ctrl+B bindings
  (`1`–`3`, `n`/`p` to step, `l` for the last window);
- the Starship prompt, which shows `lucian@login01` or `lucian@node07`, the level's path
  (`~/cluster`, `~/cluster/node07`, `~/cluster/node07/socket0`), the `research` branch, and
  the `llm-bench` virtualenv. `runClusterCommand` in `src/lib/cluster-scene/timeline.ts`
  resolves `cd` relative to the current level (`cd node07`, `cd node07/socket0`, `cd ..`,
  `cd ../..`, `cd ~`, `cd -`) and also understands `ssh node07`, `ssh login01`, `ls`,
  `pwd`, `hostname`, `sinfo`, `squeue`, `lstopo`, `help`, and `clear`;
- a horizontal drag, swipe, or trackpad scroll: right to left goes one level deeper,
  wrapping from the package back to the room.

`?cluster=node` and `?cluster=package` deep-link to a level. Six posters,
`cluster-{cluster,node,package}-{light,dark}.webp`, are captured from the real renderer.

After changing a model, palette, camera, or still pose of either scene, regenerate the
posters (the script reuses a running `pnpm dev` server or starts one). Pass `workspace` or
`cluster` to capture only one scene:

```bash
pnpm generate:scene-posters
```

### Social preview

Replace `public/images/artwork/social-preview.png` or update `media.social_preview.src`,
then update `media.social_preview.alt` to match. Keep an exact 1200 by 630 canvas. A PNG or
JPEG is the safest final format across social crawlers.

### Profile fallback

The configured profile photograph is an optimized local WebP with a transparent background. Its
About-page frame and article-byline avatar use theme tokens so the backdrop adapts to light and dark
schemes. The original SVG placeholder is retained only as a load-failure fallback; it uses no
external font, script, image, or service and its palette responds to the active color scheme.

| Asset                                    | Intended ratio or size    |
| ---------------------------------------- | ------------------------- |
| `public/images/placeholders/profile.svg` | Square profile image, 1:1 |

## Brand and interaction system

### Naming and logo components

`src/config/site.yml` deliberately separates three identity values:

- `identity.display_name`: `Lucian D. Crainic`, used in the navigation wordmark, footer,
  compact identity components, page titles, and social preview. The homepage hero does not
  repeat it.
- `identity.full_name`: `Lucian Dorin Crainic`, used on About and CV pages, in formal
  biography contexts, accessibility text where appropriate, and Person structured data.
- `identity.initials`: `LDC`, used for the mark and compact technical labels.

Do not hard-code these values in page components. Read them from validated configuration.

The logo system lives in `src/components/brand/`:

- `Logo.astro` renders the standalone mark. Use `decorative={true}` beside visible identity
  text; otherwise provide a meaningful `label`.
- `BrandLockup.astro` combines the mark with the configured display name in compact, hero,
  or footer treatments.
- `logo-geometry.ts` stores the cleaned path geometry and cropped view box derived from the
  supplied traced LDC SVG.

Logo colors inherit `--logo-primary` and `--logo-accent`, which resolve to the active
foreground and accent tokens configured for light and dark themes in
`src/styles/global.css`. The inline mark therefore adapts to light, dark, high-contrast, and
forced-colors modes without a background rectangle. To update the mark, clean and crop the
replacement SVG, preserve transparent geometry, then replace the path constants and view
box in `logo-geometry.ts`. Verify all `Logo` variants, the favicon, both themes, reduced
motion, and narrow layouts.

### Favicon and application icons

The favicon uses the same cleaned LDC path geometry in a dedicated square composition:
a dark neutral background, white primary geometry, and a brighter accent detail remain
legible against both light and dark browser chrome. It contains no wordmark or external
image dependency.

Regenerate the SVG favicon and all committed PNG sizes after changing the logo geometry:

```bash
pnpm generate:icons
```

`scripts/generate-icons.ts` is the deterministic source for `favicon.svg`, the 16 px and
32 px browser icons, the 180 px Apple touch icon, and the 192 px and 512 px manifest icons.

### README banner and badges

The repository README opens with a generated banner in a light and a dark variant,
`.github/readme/banner-light.svg` and `.github/readme/banner-dark.svg`. The README's `<picture>`
element picks the variant that matches the reader's GitHub theme. Each banner draws the LDC logo
geometry, the name, and the tagline on the site's grid and accent glow. It uses the site's own
colour tokens and only system font stacks, because GitHub renders README SVGs as images that
cannot load web fonts. `scripts/generate-readme.ts` is the only source for both files.

Below the banner, two rows of shields.io badges carry the changing information, so the banner
never needs a release-time edit:

- **Status:** the website's availability, the newest semantic-version tag, and the result of the
  latest `Deploy to GitHub Pages` run.
- **Stack:** Astro, TypeScript, Tailwind CSS, three.js, Vitest, and Playwright versions, and the
  Node.js and pnpm requirements.

The status badges are live shields.io endpoints. The stack badges are static shields.io badges
that `scripts/generate-readme.ts` writes between the `stack-badges` markers in `README.md`.
It reads the versions from the `package.json` committed alongside the README, so every branch
shows its own stack. The stack and engine list, colours, logos, and links live in that script.

Run the generator after changing a listed dependency or engine requirement, or the banner's
logo geometry, palette, or wording:

```bash
pnpm generate:readme
```

A unit test fails when the committed banners or stack badges no longer match the generator and
`package.json`, so a dependency update must include the regenerated README.

### Homepage visualization architecture

The workspace scene is split so that nothing heavy reaches the first paint:

```text
WorkspaceScene.astro           static shell, poster, location switch, lifecycle (initial JS)
└─ lib/workspace-scene/
   ├─ timeline.ts              pure: locations, copy, prompt, terminal (loaded with the shell)
   ├─ screen.ts                pure, lazy: the monitor's writing, running, and passed loop
   ├─ routines.ts              pure, lazy: tracks for Lucian, the cats, and the chair; lab state
   ├─ textures.ts              2D canvas pixel textures: screens, lab instruments, windows, floors
   ├─ models.ts                three.js low-poly builders and poses: people, cats, desk, home, office
   └─ workspace-scene-renderer.ts  camera, lights, render loop, transitions (lazy chunk)
```

- **Shell.** The `<workspace-scene>` custom element renders a `role="img"` stage whose accessible
  name describes the current location, a decorative status line (`~/home · writing tests`),
  and a `Home` / `Office` button group using `aria-pressed`. Location changes are announced
  through a polite live region. Without JavaScript the buttons stay disabled and the home
  poster is shown. `?workspace=office` deep-links to the office.
- **Loading.** An `IntersectionObserver` imports `workspace-scene-renderer.ts` only when the
  hero is within 160 px of the viewport and `webgl2` is available. Until its first frame, and
  permanently after a lost context or missing WebGL 2, the theme- and location-matched poster
  is shown through a CSS custom property on `.workspace-stage::before`.
- **Pixel look.** The scene renders at roughly 300 internal pixels wide
  (`getPixelResolution`) with `antialias: false` and a `BasicShadowMap`, and the canvas is
  upscaled with `image-rendering: pixelated`. Models are boxes and low-segment primitives with
  flat-shaded Lambert materials. Screens, instrument displays, windows, floors, and the rug are tiny
  nearest-filtered canvas textures.
- **Composition.** The standing desk, monitor, and Lucian persist across locations. Each
  location owns its floor, walls, props, and up to two practical lights, which fill a fixed
  pool of point lights so switching never recompiles shaders. Lucian's outfit changes from a
  hoodie at home to a shirt at the office. Character and outfit colours live in `LUCIAN_STYLE`
  in `models.ts`. `CAT_STYLES` describes the two real cats from a photograph: the bigger white
  calico with a split black and ginger face, and the smaller dark tortoiseshell tabby with
  ginger brindling. Each style sets the size, base coat, patches, stripes, ears, legs, and tail.
- **Routines.** Lucian, both cats, and the home chair follow looping tracks in `routines.ts`,
  which only the lazy renderer chunk imports.
  A track is a list of steps (`createTrack`): each has an action, a duration, an optional
  destination, heading, and jump arc, and starts where the previous one ended.
  `getTrackPose` interpolates position and eases turns, and `poseHero` / `poseCat` in
  `models.ts` turn an action into limb poses. Both rooms keep the typing pose at
  `WORKSPACE_STILL_TIME`, so posters and reduced motion are unchanged.
  - **Home** (64 s, `HOME_HERO_TRACK`): Lucian types, lowers the electric desk, sits as the
    chair rolls in, types seated, raises the desk, then walks to the cat tree. The smaller cat
    (`HOME_CURIOUS_CAT_TRACK`) wanders the rug and jumps onto the tree to swat at his wand
    toy. The bigger cat (`HOME_SLEEPY_CAT_TRACK`) wakes, stretches, and joins him on the floor
    while he crouches to pet it, then goes back to bed.
  - **Office** (60 s, `OFFICE_HERO_TRACK`): Lucian types, walks to the radar hardware lab on
    the left wall, returns to the desk, then eats a sandwich at the round table. The bench
    holds the radar unit under test on an ESD mat, a bench power supply and an RF signal
    generator on a wall shelf, cabled to the radar, and a monitor showing the radar display.
    At the bench (`getLabFrame`) he switches on the 28 V supply, enables the generator's
    9.40 GHz output to inject a simulated echo, and probes the unit while the display picks
    up the target and the self-test turns from TEST to PASS. While he is away, everything is
    off and the display shows STBY. Readouts use a 3×5 pixel font (`drawPixelText`).
  - The desk top, monitor, keyboard, and home desk items follow `deskLift`. The monitor loops
    through writing tests, running the suite, and `8 passed` the whole time, and the office
    laptop shows the matching CI pipeline.
- **Transition.** `getTransitionFrame` shrinks the outgoing props smallest-first, raises the
  pixel size in half steps to 3×, swaps floors, lights, and outfit at the peak, then drops the
  incoming props into place with a small overshoot (about 1.4 s in total).
- **Theme.** Light mode is daylight; dark mode is night with a desk lamp, fairy lights, lit
  skyline windows, and a stronger monitor glow. A `MutationObserver` on `data-theme` and the
  colour-scheme media query keep the scene in sync with the site theme.

### Research visualization architecture

The Research home's cluster scene follows the same split and lifecycle as the workspace
scene, and reuses its shared, three.js-free pieces:

```text
ClusterScene.astro             static shell, poster, level switch, terminal, lifecycle
styles/pixel-scene.css         stage, poster, canvas, Starship prompt, tmux bar (both scenes)
└─ lib/
   ├─ scene-shell.ts           theme, WebGL2 check, swipe and wheel gestures (both shells)
   ├─ pixel-scene/             shared lazy chunk with three.js (both renderers)
   │  ├─ kit.ts                SceneKit: cached flat materials, geometries, owned disposal
   │  ├─ pixel-font.ts         3×5 pixel font for readouts
   │  ├─ motion.ts             easing, getTransitionFrame, getPixelResolution
   │  └─ random.ts             seeded generator for procedural props and textures
   └─ cluster-scene/
      ├─ timeline.ts           pure: levels, copy, terminal (loaded with the shell)
      ├─ descriptions.ts       accessible level descriptions, rendered into the HTML
      ├─ schedule.ts           pure: Slurm schedule, packet paths (renderer only)
      ├─ textures.ts           2D canvas textures: rack fronts, wall board, PCB, die, readout
      ├─ models.ts             three.js builders for the three levels and packet fields
      └─ cluster-scene-renderer.ts  camera presets, lights, loop, transitions (lazy chunk)
```

- **Levels.** Each level owns its floor (swapped at the transition's peak) and a list of
  props (animated in build order by the workspace's `getTransitionFrame`). Each level also
  has its own camera preset; the camera cuts at the most pixelated moment of a transition.
  - **Cluster:** four CPU racks and a storage rack along the back wall, two GPU racks along
    the left, an overhead cable tray, a cooling unit, a wall status board, and Lucian typing
    at a crash cart whose monitor shows the queue. `CLUSTER_JOBS` is a deterministic 30 s
    Slurm schedule; `getNodeAllocation` colours each node's light on the rack fronts by job,
    and the status board counts allocated nodes. Packets travel the tray both ways.
  - **Node:** a motherboard with two CPU sockets (four HBM stacks on each package) between
    banks of DDR5 modules, four GPUs ringed by six HBM stacks and joined by a link bridge, an
    InfiniBand adapter, and five spinning front fans. Packets show the memory story: short,
    fast, busy HBM paths against long, slow DDR5 paths, plus PCIe, GPU-link, and network
    traffic.
  - **Package:** a compute die tiled with sixteen cores on a silicon interposer between four
    HBM stacks of eight DRAM layers. A read wave climbs each stack, cores glow as they work,
    eight wide lanes per stack feed the die, a single slow lane arrives from two
    off-package DDR5 modules, and a readout compares the two bandwidths qualitatively
    (`BANDWIDTH_BARS`; not measured values).
- **Packets.** `createPacketField` groups lanes by colour into one `InstancedMesh` each, so a
  level costs a handful of draw calls however many packets it shows. `pointOnPath`
  interpolates by arc length.
- **Theme.** Light mode is a lit machine room; dark mode dims the room so rack lights,
  screens, packets, and coloured practical lights glow.
- **Still frame.** `CLUSTER_STILL_TIME` (9 s) is the pose for posters, reduced motion, and
  the first paint; the thesis benchmark job is running at that moment.

The thesis dossiers below the hero carry two small decorative SVG diagrams (the memory
hierarchy for the MSc thesis, a tracked skeleton for the BSc thesis). They animate only
while their dossier is hovered or focused, and not at all with reduced motion.

Illustrations use shared theme tokens, unique SVG IDs, semantic titles/descriptions when
informative, and `aria-hidden` when decorative. To add one, create a typed Astro component
in the illustration directory, keep the view box tightly cropped, animate only
transform/opacity/stroke properties, and add light, dark, reduced-motion, forced-colors,
and responsive coverage as relevant.

### Motion and reduced motion

Motion communicates state rather than decorating every element:

- The Work home's workspace scene and the Research home's cluster scene animate only while
  they intersect the viewport and the tab is visible; their `requestAnimationFrame` loops stop
  otherwise and are disposed on navigation. Reduced motion freezes both on their still frame.
- The blog index's "more notes" tile has a blinking terminal cursor, removed with reduced
  motion; the thesis dossier diagrams animate only on hover or focus.
- A one-pixel progress line beneath the sticky homepage navigation follows native page
  scrolling through a passive, requestAnimationFrame-throttled update.
- The Simulate log and Automate pipeline play once when they scroll into view and replay from
  their title-bar button; the Verify editor runs its test only when Play is pressed. Every animation is finite. The hero's role line has a pulsing
  status light. Reduced motion shows the finished demos and removes the pulse.
- Project cards expose a compact verification trace; blog cards move from note to published.
- Article pages show reading progress using a requestAnimationFrame-gated scroll update.

Scripts avoid unbounded animation loops and layout-property animation; the two scenes' render
loops are the only continuous animations and are gated on visibility as described above.
`prefers-reduced-motion: reduce` stops those loops, renders one deterministic still frame (the
same pose as the posters), and makes location and level changes instant
while keeping the switch, status, and accessible description fully available.

### Command palette

Press <kbd>⌘ K</kbd> or <kbd>Ctrl K</kbd>, or use the search button in the header, to open the
command palette. It is a terminal-style navigator for the site: a `❯ cd` prompt above two
groups of destinations, with a key-hint footer.

- **Pages:** every page in either view's navigation, once, with its path on the right. The page
  you are on is marked "here".
- **Views:** a switch to each view's home, shown as `git checkout <view>` to match the header's
  branch switch.

Typing filters the list. A command matches when its label contains the query, or when a word of
its description, path, or keywords starts with it (or contains it, from three characters on).
The best match is highlighted: a label prefix outranks a label match, which outranks a
description match. Enter opens it, and the arrow keys move the highlight while focus stays in
the prompt. The input is an ARIA combobox that points at the highlighted option with
`aria-activedescendant`. The listbox is also focusable, so keyboard users can scroll it. An
empty result reads `cd: no such page: <query>`. The palette is anchored near the top of the
viewport, so the prompt does not move while the results shrink. Escape, the close button, or
a click on the backdrop closes it and returns focus to the control that opened it.

`src/lib/interactions/commands.ts` builds the commands from `views` in `site.yml`, with
friendlier copy for the shipped pages, and holds the ranking used by the browser.
`src/components/interactions/CommandPalette.astro` renders the dialog and owns its script,
which `BaseLayout.astro` mounts on every page. The 404 page opens it through
`data-command-palette-open`, and opening it closes the mobile menu or branch switch through the
shared `ldc:close-overlays` event.

## Personal content sources

Public identity and professional content are validated in `src/config/site.yml` by
`src/config/schema.ts`. The current profile was derived from the supplied CV (updated for the
Test Lead role, December 2026) and the supplied LinkedIn role description, then organized
into identity, experience,
education, skills, highlights, languages, interests, and current-interest collections.
Repository synchronization remains the primary source for project metadata when it differs
from older CV wording.

The downloadable light and dark PDFs come from `LucianCrainic/curriculumvitae`, branch
`main`, under `output/pdf/`, and are synchronized to the stable filenames configured under
`cv.themes`. The TeX CV includes a telephone number; that number is intentionally absent
from configuration, page source, structured data, and generated public HTML. It remains
available only inside the downloadable CV unless a future explicit, reviewed configuration
flag allows it.

The supplied profile photograph is optimized under `public/images/profile/` and configured through
`media.profile.src` and `media.profile.alt`. Future replacements should keep the same local,
reviewed-media workflow and must not substitute a stock or fictional portrait.

## GitHub synchronization and troubleshooting

Refresh repositories manually with:

```bash
pnpm sync:github
```

The synchronizer reads enabled accounts, handles API pagination, applies configuration,
normalizes repository metadata, and writes the static generated data used by the site.
Frontend code never calls the GitHub API.

If synchronization reports an API limit or outage:

1. Confirm that `.env` contains `GH_TOKEN` and that the shell or script runner loads it.
2. Confirm that the token can read the configured public accounts.
3. Check account logins, repository full names, and network access.
4. Retry after GitHub's limit window resets.
5. Keep the last known valid generated repository file available for offline builds.

Do not paste token values into an issue or build log. Status codes, account names, and
GitHub request IDs are generally sufficient for diagnosis.

## Accessibility and media expectations

The target is WCAG 2.2 AA. New content should preserve:

- Semantic heading order and descriptive link text
- Keyboard access and visible focus indication
- Sufficient contrast in both themes
- Reduced-motion behavior
- Useful labels for search fields and controls
- Responsive code blocks, tables, and media
- Meaningful alternative text for informative images
- Empty alternative text for decorative images

Configured profile media, repository overrides, and blog covers are validated for required
alternative text. Describe the information conveyed, not the image filename or the words
"image of."

Run `pnpm test:e2e` after navigation, interactions, theme behavior, or responsive layout
changes. The Playwright suite includes desktop/mobile coverage and automated accessibility
checks.

## GitHub Pages deployment

The workflow in `.github/workflows/deploy.yml` runs:

- Only when a Git tag is pushed

It checks out the pinned public blogs submodule, installs from the frozen lockfile, synchronizes
GitHub repositories and the CV, validates configuration and content, checks formatting, lints,
installs the browsers needed by Mermaid and the end-to-end suite, type-checks, runs unit and
desktop/mobile browser accessibility tests, builds the static site, verifies performance budgets,
uploads `dist/`, and deploys through GitHub Pages. Deployment
concurrency cancels an older in-progress run when a newer run starts. The workflow passes the
pushed tag to the static build as `PUBLIC_RELEASE_TAG`, and the footer displays that exact release
tag.

Create releases from a reviewed commit on `main` with an annotated tag, then push it:

```bash
git switch main
git pull --ff-only
git tag -a 1.0.0 -m "Release 1.0.0"
git push origin 1.0.0
```

Pushing the tag starts the deployment. A normal branch push does not run the workflow. For a
local build that should display a representative release label, set the same variable explicitly:

```bash
PUBLIC_RELEASE_TAG=1.0.0-local pnpm build:site
```

Required repository settings:

1. Open **Settings → Pages** in `LucianCrainic/luciancrainic.github.io`.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Keep `main` as the default production branch.
4. Allow the included workflow to use its declared job permissions. The build job has
   read-only contents and Pages access; only the deploy job receives `pages: write` and
   `id-token: write`.
5. No repository-name base path is needed. The site is configured for
   `https://luciancrainic.github.io/`.

To reproduce the production build locally:

```bash
git submodule update --init --recursive
pnpm install --frozen-lockfile
pnpm sync
pnpm validate
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build:site
```

## Content and assets to replace

- [x] Add profile photograph
- [ ] Add screenshots for featured projects
- [x] Publish the living blog-format demonstration
- [ ] Add article-specific blog covers where useful
- [ ] Review public professional copy before each deployment

Also review every repository description and override before presenting it as a technical
claim. Keep private contact information out of site configuration and generated content.
