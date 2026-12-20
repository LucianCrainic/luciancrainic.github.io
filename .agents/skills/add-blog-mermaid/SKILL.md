---
name: add-blog-mermaid
description: Author accessible Mermaid diagrams in Lucian Crainic portfolio blog Markdown or MDX and verify their static SVG rendering. Use when Codex needs a flowchart, sequence diagram, state diagram, timeline, class diagram, or other Mermaid graph inside an article.
---

# Add a blog Mermaid diagram

1. Choose the smallest diagram type that communicates the relationship. Keep nodes and labels short
   enough to remain legible on a phone.
2. Add a fenced `mermaid` block directly to the article. Include both `accTitle` and `accDescr` so
   the build-rendered SVG has an accessible name and description:

   ````markdown
   ```mermaid
   flowchart TB
     accTitle: Blog publishing pipeline
     accDescr: A draft is validated, reviewed, pinned by the portfolio, and released from a tag.
     Draft[Draft article] --> Validate[Validate content]
     Validate --> Review[Review]
     Review --> Release[Tagged release]

     classDef draft fill:#1d4ed8,stroke:#93c5fd,color:#ffffff,stroke-width:2px;
     classDef check fill:#047857,stroke:#6ee7b7,color:#ffffff,stroke-width:2px;
     classDef release fill:#6d28d9,stroke:#c4b5fd,color:#ffffff,stroke-width:2px;
     class Draft draft;
     class Validate,Review check;
     class Release release;
   ```
   ````

3. Do not paste Mermaid-generated SVG into the article, add client-side Mermaid scripts, or depend
   on a CDN. The portfolio's Markdown pipeline renders light and dark SVG images in a responsive
   `<picture>` at build time.
4. Let the shared renderer own the base light/dark theme, security level, typography, and
   containment. When color communicates meaning, use a small set of explicit `classDef` roles with
   high-contrast fill, border, and text colors that remain legible on both light and dark surfaces.
   Prefer compact top-to-bottom graphs over long horizontal chains on article-sized screens.
5. Run `pnpm build:site`; treat any Mermaid parse or render error as a release blocker. Inspect the
   generated diagram in the site's forced light and forced dark modes and at mobile width. Verify
   that the displayed image changes with the site theme, not only the operating-system preference.
   Add a browser assertion when a new diagram type or renderer behavior is introduced.
