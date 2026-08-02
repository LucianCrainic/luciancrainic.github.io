# Repository guidance

Use the repository-local `$maintain-portfolio` skill for implementation, content, synchronization, testing, documentation, and release work.

## Architecture

- Treat `src/config/site.yml` as the source of truth for public profile data, navigation, project presentation, CV sources, media, and theme defaults.
- Keep `src/config/schema.ts` aligned with every configuration shape change.
- Treat the `content/blog/` submodule as externally authored blog content, with posts under
  `content/blog/posts/`, and `src/generated/repositories.json` as generated GitHub data.
- Keep external access in build-time scripts. Browser code must not call GitHub or expose tokens.
- Keep the site statically renderable. Client-side code is for progressive enhancement only.

## Working rules

- Read the relevant section of `docs/guide.md` before changing an unfamiliar subsystem.
- Preserve unrelated and pre-existing worktree changes.
- Use pnpm and the versions declared in `package.json`; do not add dependencies unless the task requires them.
- Update `docs/guide.md` when architecture, commands, configuration, content workflows, or deployment behavior changes. Keep the root `README.md` minimal.
- Keep the telephone number out of site configuration, generated HTML, structured data, and tests. It may remain inside the downloadable CV PDFs.
- Preserve light/dark theme parity, reduced-motion behavior, keyboard operation, accessible names, and responsive containment.
- Keep GitHub Pages deployment tag-only and preserve `PUBLIC_RELEASE_TAG` as the footer's release source.

## Verification

Run checks proportional to the change. Before handing off a cross-cutting or release change, run the complete sequence:

```bash
pnpm validate
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build:site
```

Run `pnpm sync:cv` after CV configuration or source changes. Run `pnpm sync:github` after GitHub account, repository, normalization, or override changes.

## Code review rules

- Flag generated files that were edited without updating or running their owning synchronizer.
- Flag any browser-side secret, GitHub API request, telephone exposure, broken theme counterpart, inaccessible interaction, or non-tag deployment trigger.
- Require tests for behavior changes and documentation updates for workflow changes.
