---
name: release-portfolio
description: Prepare, verify, and publish tag-only releases for the Lucian Crainic portfolio, with separate workflows for software changes and externally authored blog posts. Use when Codex is explicitly asked to release portfolio software, publish a blog post, create or push a release tag, or run and monitor the complete GitHub Pages release pipeline.
---

# Release the portfolio

Use this skill only for an explicit release request. Keep deployment tag-only and preserve
`PUBLIC_RELEASE_TAG` as the footer's release source.

## Preflight every release

1. Read `AGENTS.md`, the release section of `docs/guide.md`, and `$maintain-portfolio`.
2. Confirm the portfolio and any blog checkout are on `main`, synchronized with their remotes, and
   free of unrelated changes. Stop before overwriting or bundling unrelated work.
3. Inspect commits and tags. Choose a new semantic version that reflects the change; never move,
   replace, or reuse an existing tag.
4. Review the complete diff for private data, browser-side network access, generated-file drift,
   inaccessible content, missing theme or reduced-motion behavior, and non-tag deployment triggers.

## Release software

1. Synchronize generated sources with `pnpm sync`. Review and intentionally include any resulting
   GitHub or CV updates.
2. Regenerate the README banner for the chosen version with
   `pnpm generate:readme-banner --release <new-version>` and review both SVGs.
3. Run the full local quality gate shown below.
4. Commit the reviewed portfolio changes, push `main`, create an annotated release tag on that exact
   commit, and push only the new tag.

## Release a blog post

1. Work in the standalone `LucianCrainic/blogs` checkout. Confirm the target post has `draft: false`,
   valid dates and metadata, meaningful image alternatives, and no unfinished placeholders.
2. From the portfolio checkout, run:

   ```bash
   pnpm validate -- --content-dir ../blogs/posts
   ```

3. Commit and push the blog repository first. Wait for its compatibility workflow to pass.
4. In the portfolio, update `content/blog` to the exact pushed commit, review the submodule log and
   pointer diff, and stage the pointer with the related renderer, documentation, or test changes.
5. Synchronize generated sources, run the full local quality gate, commit, and push portfolio
   `main`. Create and push a new annotated portfolio tag.

## Full local quality gate

Run in this order and stop on the first failure:

```bash
pnpm validate
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
PUBLIC_RELEASE_TAG=<new-version>-local pnpm build:site
git diff --check
```

After the tag push, monitor the matching `Deploy to GitHub Pages` workflow to completion. Verify the
deployed URL, the article route for blog releases, and the footer's exact release tag. Report both
repository commits, the tag, workflow result, and production URL.
