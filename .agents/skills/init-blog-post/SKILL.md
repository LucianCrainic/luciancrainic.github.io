---
name: init-blog-post
description: Initialize a valid, unpublished article folder in the LucianCrainic/blogs source repository. Use when Codex needs to start a blank portfolio blog post, choose its folder slug and frontmatter, or create the standard README.md scaffold before writing.
---

# Initialize a blog post

1. Work in the standalone `LucianCrainic/blogs` checkout, never directly in the portfolio's
   `content/blog` submodule. Confirm it is on `main` and preserve unrelated changes.
2. Choose a lowercase kebab-case slug. Use the title-derived default unless the route must differ
   from the article folder.
3. Run the bundled initializer from the portfolio root:

   ```bash
   node .agents/skills/init-blog-post/scripts/init-blog-post.mjs \
     --repo ../blogs \
     --title "Article title" \
     --category passion \
     --tags systems,performance
   ```

   Add `--slug`, `--description`, or `--date YYYY-MM-DD` only when their defaults are unsuitable.

4. Keep the generated `draft: true` until the article is complete and explicitly approved for
   publication. Add `cover` and `cover_alt` together only after a real cover exists.
5. Write the article, add adjacent media, then validate from the portfolio checkout:

   ```bash
   pnpm validate -- --content-dir ../blogs/posts
   ```

6. Report the created path and any placeholders still requiring author input. Do not commit or
   publish unless the user also requests a release.

The initializer refuses invalid categories, tags, dates, unsafe slugs, and existing destinations.
