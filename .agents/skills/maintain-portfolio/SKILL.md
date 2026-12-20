---
name: maintain-portfolio
description: Maintain and extend the Lucian Crainic Astro portfolio safely. Use for changes to site configuration, pages, components, styles, blog content, GitHub or CV synchronization, tests, documentation, performance budgets, and tag-based GitHub Pages releases in this repository.
---

# Maintain the portfolio

## Orient

1. Inspect `git status --short --branch` and preserve unrelated changes.
2. Read `AGENTS.md` and the relevant sections of `docs/guide.md`. Locate sections first with `rg -n '^#{1,3} ' docs/guide.md`; do not load the whole guide when a focused section is enough.
3. Inspect the source, tests, and configuration that own the requested behavior before editing.

## Follow the ownership map

- Public profile, navigation, repository presentation, CV sources, media, and theme defaults: `src/config/site.yml` plus `src/config/schema.ts`.
- Pages and metadata: `src/pages/` and `src/layouts/BaseLayout.astro`.
- Shared UI and interactions: `src/components/`, `src/styles/`, and adjacent end-to-end tests.
- Blog source: `content/blog/`; collection and normalization logic: `src/content.config.ts` and `src/lib/blog/`.
- GitHub data: `scripts/sync-github.ts`, `src/lib/github/`, configuration overrides, and generated `src/generated/repositories.json`.
- CV data: `scripts/sync-cv.ts`, `src/config/site.yml`, `public/cv/`, and `/cv` page tests.
- Deployment and release tag: `.github/workflows/deploy.yml` and `src/components/layout/Footer.astro`.
- Human documentation: `docs/guide.md`. Keep `README.md` as the short repository landing page.

Never hand-edit synchronized output as the only implementation. Change its source or synchronizer, then regenerate it.

## Implement

1. Keep changes configuration-driven and statically renderable.
2. Preserve the established visual language and light/dark behavior. Use existing tokens, components, and assets before creating new ones.
3. Keep network synchronization and credentials on the build side. Do not add browser GitHub requests or public token variables.
4. Keep authored, generated, and cached content boundaries explicit.
5. Add or update the closest unit or Playwright regression test for behavior changes.
6. Update `docs/guide.md` when a command, architecture boundary, configuration contract, content workflow, or release procedure changes.

## Validate

Choose the narrowest useful checks, then expand for cross-cutting work:

- Configuration or content: `pnpm validate` and relevant unit tests.
- TypeScript, Astro, or component work: `pnpm lint`, `pnpm typecheck`, and relevant tests.
- UI, theme, navigation, accessibility, or responsive work: relevant Playwright tests; use the full `pnpm test:e2e` before release.
- GitHub synchronization: `pnpm sync:github`, `pnpm validate`, and GitHub unit tests.
- CV synchronization: `pnpm sync:cv`, verify both PDF signatures and paths, then run CV unit and browser tests.
- Workflow or release work: parse the YAML, run the full validation sequence in `AGENTS.md`, and build with a representative `PUBLIC_RELEASE_TAG`.
- Documentation-only work: `pnpm format:check` plus link and path inspection.

Before handoff, run `git diff --check` and report checks actually run, skipped checks, and any pre-existing warnings.

## Guardrails

- Do not expose the telephone number outside the downloadable PDFs.
- Do not weaken reduced-motion, keyboard, accessible-name, or overflow behavior.
- Do not restore branch, schedule, or manual deployment triggers unless the user explicitly changes the release policy.
- Do not add dependencies, external services, or client-side data fetching when existing build-time patterns solve the task.
- Do not overwrite unrelated worktree changes or silently commit, tag, push, or deploy.
