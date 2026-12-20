---
name: add-blog-svg
description: Create and embed accessible, responsive, theme-aware static SVG illustrations in Lucian Crainic portfolio blog posts. Use when Codex needs an architecture diagram, chart, annotated schematic, or other local vector image beside an article README.
---

# Add a blog SVG

1. Work in the standalone blogs checkout and keep the SVG beside the target article.
2. Start from `assets/static-diagram.svg` when useful. Replace every placeholder title, description,
   label, and geometry; do not ship the template unchanged.
3. Preserve a `viewBox`, use vector text large enough to read on mobile, and avoid raster data URIs,
   scripts, external fonts, remote resources, or private data.
4. Provide coherent light and dark palettes inside the SVG with `prefers-color-scheme`. Add a
   `forced-colors` fallback when strokes or fills convey structure.
5. Embed the file with Markdown and meaningful alternative text:

   ```markdown
   ![Request stages flowing from parsing through validation to publication](./pipeline.svg)
   ```

   The Markdown alternative text is the accessible name when the SVG is loaded as an image. Keep
   `<title>` and `<desc>` in the SVG for direct viewing too.

6. Inspect the rendered article at mobile and desktop widths in light and dark themes. Then run the
   external-content validator and the portfolio build.
