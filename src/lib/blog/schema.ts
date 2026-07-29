import { z } from 'zod';

import { BLOG_CATEGORY_IDS } from '../../types/blog';

export const blogCategorySchema = z.enum(BLOG_CATEGORY_IDS);

export const blogSlugSchema = z
  .string()
  .trim()
  .min(1, 'Slug cannot be empty.')
  .max(120, 'Slug must be 120 characters or fewer.')
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug must contain only lowercase letters, numbers, and single hyphens.'
  );

export const blogTagSchema = z
  .string()
  .trim()
  .min(1, 'Tags cannot be empty.')
  .max(40, 'Tags must be 40 characters or fewer.')
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Tags must contain only lowercase letters, numbers, and single hyphens.'
  );

export const blogDateSchema = z
  .union([
    z.date(),
    z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use an ISO date in YYYY-MM-DD format.')
  ])
  .transform((value, context) => {
    const date =
      value instanceof Date ? new Date(value.getTime()) : new Date(`${value}T00:00:00.000Z`);

    if (Number.isNaN(date.getTime())) {
      context.addIssue({
        code: 'custom',
        message: 'Date is not a valid calendar date.'
      });
      return z.NEVER;
    }

    if (typeof value === 'string' && date.toISOString().slice(0, 10) !== value) {
      context.addIssue({
        code: 'custom',
        message: 'Date is not a valid calendar date.'
      });
      return z.NEVER;
    }

    return date;
  });

export const blogCoverPathSchema = z.string().trim().min(1, 'Cover path cannot be empty.');

export function createBlogFrontmatterSchema<
  TCoverSchema extends z.ZodType<unknown> = typeof blogCoverPathSchema
>(coverSchema: TCoverSchema = blogCoverPathSchema as unknown as TCoverSchema) {
  return z
    .object({
      title: z
        .string()
        .trim()
        .min(1, 'Title is required.')
        .max(120, 'Title must be 120 characters or fewer.'),
      description: z
        .string()
        .trim()
        .min(1, 'Description is required.')
        .max(240, 'Description must be 240 characters or fewer.'),
      slug: blogSlugSchema.optional(),
      published: blogDateSchema,
      updated: blogDateSchema.optional(),
      category: blogCategorySchema,
      tags: z
        .array(blogTagSchema)
        .min(1, 'Add at least one tag.')
        .max(12, 'Use no more than 12 tags.'),
      draft: z.boolean().default(false),
      featured: z.boolean().default(false),
      cover: coverSchema.optional(),
      cover_alt: z
        .string()
        .trim()
        .min(1, 'Cover alternative text cannot be empty.')
        .max(220, 'Cover alternative text must be 220 characters or fewer.')
        .optional()
    })
    .superRefine((data, context) => {
      const duplicateTags = data.tags.filter((tag, index) => data.tags.indexOf(tag) !== index);

      if (duplicateTags.length > 0) {
        context.addIssue({
          code: 'custom',
          path: ['tags'],
          message: `Tags must be unique. Duplicate: ${duplicateTags[0]}.`
        });
      }

      if (data.updated && data.updated < data.published) {
        context.addIssue({
          code: 'custom',
          path: ['updated'],
          message: 'Updated date cannot be earlier than published date.'
        });
      }

      if (data.cover && !data.cover_alt) {
        context.addIssue({
          code: 'custom',
          path: ['cover_alt'],
          message: 'cover_alt is required when cover is provided.'
        });
      }

      if (!data.cover && data.cover_alt) {
        context.addIssue({
          code: 'custom',
          path: ['cover_alt'],
          message: 'cover_alt should only be set when cover is provided.'
        });
      }
    });
}

export const blogFrontmatterSchema = createBlogFrontmatterSchema();

export type ParsedBlogFrontmatter = z.infer<typeof blogFrontmatterSchema>;
