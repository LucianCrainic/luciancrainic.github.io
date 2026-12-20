import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';

import { createBlogFrontmatterSchema } from './lib/blog/schema';

const blog = defineCollection({
  loader: glob({
    base: './content/blog/posts',
    pattern: '**/README.{md,mdx}'
  }),
  schema: ({ image }) => createBlogFrontmatterSchema(image())
});

export const collections = { blog };
