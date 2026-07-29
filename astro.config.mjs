import mdx from '@astrojs/mdx';
import { unified } from '@astrojs/markdown-remark';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import expressiveCode from 'astro-expressive-code';
import { defineConfig } from 'astro/config';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeSlug from 'rehype-slug';

export default defineConfig({
  site: 'https://luciancrainic.github.io',
  output: 'static',
  integrations: [
    expressiveCode({
      themes: ['github-light', 'github-dark'],
      styleOverrides: {
        borderRadius: '0.75rem',
        codeFontFamily: 'var(--font-mono)'
      }
    }),
    mdx(),
    sitemap()
  ],
  markdown: {
    processor: unified({
      gfm: true,
      rehypePlugins: [
        rehypeSlug,
        [
          rehypeAutolinkHeadings,
          {
            behavior: 'wrap',
            properties: {
              className: ['heading-anchor']
            }
          }
        ]
      ]
    }),
    shikiConfig: {
      wrap: true
    }
  },
  vite: {
    plugins: [tailwindcss()]
  }
});
