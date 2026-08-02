import { describe, expect, it } from 'vitest';

import rehypeArticleElements from '../../src/lib/blog/rehype-article-elements.mjs';

interface TestNode {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  value?: string;
  children?: TestNode[];
}

describe('article Markdown elements', () => {
  it('turns GitHub alert markers into labeled callouts', () => {
    const tree: TestNode = {
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'blockquote',
          properties: {},
          children: [
            {
              type: 'element',
              tagName: 'p',
              properties: {},
              children: [
                { type: 'text', value: '[!TIP]\n' },
                { type: 'text', value: 'Keep the graph compact.' }
              ]
            }
          ]
        }
      ]
    };

    rehypeArticleElements()(tree);

    const alert = tree.children![0]!;
    expect(alert.tagName).toBe('aside');
    expect(alert.properties).toMatchObject({
      className: ['article-alert', 'article-alert--tip'],
      role: 'note'
    });
    expect(alert.children![0]!.children![0]!.value).toBe('Tip');
    expect(alert.children![1]!.children![0]!.value).toBe('Keep the graph compact.');
  });

  it('marks only explicitly replayable SVG images and consumes the sentinel title', () => {
    const tree: TestNode = {
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'img',
          properties: {
            src: './signal.svg',
            title: 'replayable-animation',
            alt: 'A signal moves'
          },
          children: []
        },
        {
          type: 'element',
          tagName: 'img',
          properties: { src: './architecture.svg', alt: 'Architecture' },
          children: []
        }
      ]
    };

    rehypeArticleElements()(tree);

    expect(tree.children![0]!.properties).toMatchObject({ className: ['article-svg-animation'] });
    expect(tree.children![0]!.properties).not.toHaveProperty('title');
    expect(tree.children![1]!.properties).not.toHaveProperty('className');
  });
});
