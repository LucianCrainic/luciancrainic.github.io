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
   the asset with meaningful Markdown alternative text.
5. Verify the animation at normal motion and with reduced motion enabled. Check mobile containment,
   then run the external-content validator and `pnpm test:e2e` when behavior or layout changed.
