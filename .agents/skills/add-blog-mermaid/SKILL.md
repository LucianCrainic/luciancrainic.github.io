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
   flowchart LR
     accTitle: Blog publishing pipeline
     accDescr: A draft is validated, reviewed, pinned by the portfolio, and released from a tag.
     Draft[Draft article] --> Validate[Validate content]
     Validate --> Review[Review]
     Review --> Release[Tagged release]
   ```
   ````

3. Do not paste Mermaid-generated SVG into the article, add client-side Mermaid scripts, or depend
   on a CDN. The portfolio's Markdown pipeline renders light and dark SVG images in a responsive
   `<picture>` at build time.
4. Avoid diagram-level theme overrides unless the user requests a special semantic palette. The
   shared renderer owns colors, security level, typography, and containment.
5. Run `pnpm build:site`; treat any Mermaid parse or render error as a release blocker. Inspect the
   generated diagram in light and dark pages and at mobile width. Add a browser assertion when a new
   diagram type or renderer behavior is introduced.
