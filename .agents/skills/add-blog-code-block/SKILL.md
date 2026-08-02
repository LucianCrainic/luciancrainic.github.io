---
name: add-blog-code-block
description: Add or improve syntax-highlighted code examples in Lucian Crainic portfolio blog Markdown or MDX. Use when Codex needs to author fenced code, shell commands, configuration samples, diffs, line highlighting, captions, or copyable and responsive technical examples inside a post.
---

# Add a blog code block

1. Edit the article in the standalone `LucianCrainic/blogs` checkout.
2. Use an exact fenced-code language such as `ts`, `python`, `cpp`, `bash`, `yaml`, `json`, or
   `diff`; use `text` only when no grammar applies. Never use a Mermaid fence for ordinary code.
3. Keep the sample focused and internally consistent. Include imports, surrounding types, expected
   output, or a short explanation when a reader could not otherwise run or understand it.
4. Prefer a descriptive Expressive Code title for non-trivial files or terminal sessions:

   ````markdown
   ```ts title="src/example.ts"
   export function double(value: number): number {
     return value * 2;
   }
   ```
   ````

5. Do not add custom copy buttons or horizontal-scroll wrappers. The portfolio renderer owns
   highlighting, responsive overflow, keyboard focus, and copy behavior.
6. Do not place credentials, private hostnames, telephone numbers, or real production data in an
   example. Mark fictional values where ambiguity is possible.
7. Run `pnpm validate -- --content-dir ../blogs/posts`, then render the article through
   `pnpm build:site`. Add or update the nearest browser assertion when the example exercises a new
   rendering behavior.
