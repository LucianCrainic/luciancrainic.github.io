import mdx from '@astrojs/mdx';
import { unified } from '@astrojs/markdown-remark';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import expressiveCode from 'astro-expressive-code';
import { defineConfig } from 'astro/config';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeMermaid from 'rehype-mermaid';
import rehypeSlug from 'rehype-slug';

import rehypeArticleElements from './src/lib/blog/rehype-article-elements.mjs';
import rehypeOptimizeMermaid from './src/lib/blog/rehype-optimize-mermaid.mjs';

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
        rehypeArticleElements,
        [
          rehypeMermaid,
          {
            strategy: 'img-svg',
            colorScheme: 'light',
            dark: {
              securityLevel: 'strict',
              theme: 'base',
              darkMode: true,
              fontFamily: 'Manrope, ui-sans-serif, system-ui, sans-serif',
              themeVariables: {
                background: '#171a1e',
                primaryColor: '#242851',
                primaryTextColor: '#eef0f3',
                primaryBorderColor: '#8d93ff',
                secondaryColor: '#173c31',
                secondaryTextColor: '#eef0f3',
                secondaryBorderColor: '#68d4a9',
                tertiaryColor: '#3e301b',
                tertiaryTextColor: '#eef0f3',
                tertiaryBorderColor: '#e5b461',
                lineColor: '#b5bac3',
                textColor: '#eef0f3',
                edgeLabelBackground: '#171a1e',
                clusterBkg: '#1c2025',
                clusterBorder: '#434a54'
              }
            },
            mermaidConfig: {
              securityLevel: 'strict',
              theme: 'base',
              fontFamily: 'Manrope, ui-sans-serif, system-ui, sans-serif',
              themeVariables: {
                background: '#fdfdfb',
                primaryColor: '#e8e9ff',
                primaryTextColor: '#17191d',
                primaryBorderColor: '#4d55d7',
                secondaryColor: '#e0f4eb',
                secondaryTextColor: '#17191d',
                secondaryBorderColor: '#187653',
                tertiaryColor: '#f9edd5',
                tertiaryTextColor: '#17191d',
                tertiaryBorderColor: '#8f5b13',
                lineColor: '#525761',
                textColor: '#17191d',
                edgeLabelBackground: '#fdfdfb',
                clusterBkg: '#efefeb',
                clusterBorder: '#b9bcb7'
              }
            }
          }
        ],
        rehypeOptimizeMermaid,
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
    plugins: [tailwindcss()],
    build: {
      rollupOptions: {
        output: {
          /*
           * Both 3D scenes lazily import three.js and the shared pixel-scene kit. One stable
           * chunk name lets the performance budget tell that deferred code from initial scripts.
           */
          manualChunks(id) {
            if (id.includes('/node_modules/three/') || id.includes('/src/lib/pixel-scene/')) {
              return 'pixel-scene';
            }
            return undefined;
          }
        }
      }
    }
  }
});
