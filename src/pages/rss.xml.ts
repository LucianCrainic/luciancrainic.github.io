import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getBlogPosts } from '@/lib/blog';
import { loadSiteConfig } from '@/lib/config';

const escapeXml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

export async function GET(context: APIContext) {
  const config = loadSiteConfig();
  const posts = await getBlogPosts({ includeDrafts: false });

  return rss({
    title: `${config.identity.display_name} — Blog`,
    description: config.site.description,
    site: context.site ?? config.site.site_url,
    trailingSlash: false,
    items: posts.map((post) => ({
      title: post.title,
      description: post.description,
      pubDate: post.published,
      link: post.url,
      categories: [post.category, ...post.tags],
      customData: post.updated
        ? `<updated>${escapeXml(post.updated.toISOString())}</updated>`
        : undefined
    })),
    customData: `<language>${escapeXml(config.site.language)}</language>`
  });
}
