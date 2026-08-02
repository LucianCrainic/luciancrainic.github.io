---
name: add-blog-animation
description: Create and embed restrained, accessible SVG animations in Lucian Crainic portfolio blog posts. Use when Codex needs to visualize a process, state transition, data movement, or timing concept while preserving reduced-motion, theme, and static-rendering behavior.
---

# Add a blog animation

1. Use animation only when motion explains change or sequence better than a static diagram. Prefer a
   local self-contained SVG over GIF, video, remote embeds, or article scripts.
2. Work in the standalone blogs checkout. Copy `assets/animated-signal.svg` beside the article and
   replace all placeholder semantics, labels, geometry, and timing.
3. Keep motion transform- or opacity-based, finite, and restrained. Do not create a permanent loop.
   Preserve the template's `prefers-reduced-motion: reduce` rule so the first frame remains complete
   and understandable without movement.
4. Maintain light, dark, and forced-color palettes. Keep `<title>` and `<desc>` accurate and embed
   the asset with meaningful Markdown alternative text. Add the exact Markdown title
   `"replayable-animation"` to opt into the portfolio's accessible replay control:

   ```markdown
   ![A signal moves from cache to decoder](./cache-signal.svg 'replayable-animation')
   ```

5. Keep replay behavior owned by the portfolio renderer. Do not add buttons, scripts, event
   handlers, or looping logic inside the article or SVG. The renderer reloads the isolated SVG and
   hides the replay control when the reader prefers reduced motion.
6. Verify the initial animation and replay at normal motion, then verify the complete static state
   with reduced motion enabled. Check mobile containment and keyboard focus, then run the external
   content validator and `pnpm test:e2e` when behavior or layout changed.
