#!/usr/bin/env node
/* global console, process */

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const categories = new Set(['work', 'personal', 'passion']);
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function usage(message) {
  if (message) console.error(message);
  console.error(
    'Usage: init-blog-post.mjs --repo <blogs-checkout> --title <title> ' +
      '[--description <text>] [--slug <slug>] [--date YYYY-MM-DD] ' +
      '[--category work|personal|passion] [--tags tag-one,tag-two]'
  );
  process.exit(1);
}

function parseArguments(arguments_) {
  const options = {
    category: 'passion',
    date: new Date().toISOString().slice(0, 10),
    tags: ['notes']
  };

  for (let index = 0; index < arguments_.length; index += 1) {
    const key = arguments_[index];
    const value = arguments_[index + 1];
    if (!key?.startsWith('--') || !value || value.startsWith('--'))
      usage(`Missing value for ${key}.`);

    switch (key) {
      case '--repo':
        options.repo = value;
        break;
      case '--title':
        options.title = value.trim();
        break;
      case '--description':
        options.description = value.trim();
        break;
      case '--slug':
        options.slug = value.trim();
        break;
      case '--date':
        options.date = value.trim();
        break;
      case '--category':
        options.category = value.trim();
        break;
      case '--tags':
        options.tags = value
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean);
        break;
      default:
        usage(`Unknown argument: ${key}`);
    }
    index += 1;
  }

  return options;
}

function slugify(value) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .replace(/-{2,}/g, '-');
}

function yamlString(value) {
  return JSON.stringify(value);
}

const options = parseArguments(process.argv.slice(2));
if (!options.repo) usage('--repo is required.');
if (!options.title) usage('--title is required.');
if (options.title.length > 120) usage('--title must be 120 characters or fewer.');
if (!categories.has(options.category)) usage(`Unsupported category: ${options.category}`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(options.date)) usage('--date must use YYYY-MM-DD.');
const parsedDate = new Date(`${options.date}T00:00:00.000Z`);
if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== options.date) {
  usage('--date must be a valid calendar date.');
}

const slug = options.slug || slugify(options.title);
if (!slugPattern.test(slug) || slug.length > 120) usage(`Invalid slug: ${slug}`);
if (options.tags.length === 0 || options.tags.length > 12)
  usage('Use between one and twelve tags.');
if (new Set(options.tags).size !== options.tags.length) usage('Tags must be unique.');
for (const tag of options.tags) {
  if (!slugPattern.test(tag) || tag.length > 40) usage(`Invalid tag: ${tag}`);
}

const description = options.description || `Draft article about ${options.title}.`;
if (description.length > 240) usage('--description must be 240 characters or fewer.');

const postDirectory = path.resolve(options.repo, 'posts', slug);
const readme = path.join(postDirectory, 'README.md');
const source = `---
title: ${yamlString(options.title)}
description: ${yamlString(description)}
published: ${options.date}
updated: ${options.date}
category: ${options.category}
tags:
${options.tags.map((tag) => `  - ${tag}`).join('\n')}
draft: true
featured: false
---

# ${options.title}

Write the article introduction here.
`;

try {
  await mkdir(postDirectory, { recursive: false });
  await writeFile(readme, source, { flag: 'wx' });
  console.log(readme);
} catch (error) {
  if (error && typeof error === 'object' && 'code' in error && error.code === 'EEXIST') {
    usage(`Destination already exists: ${postDirectory}`);
  }
  throw error;
}
