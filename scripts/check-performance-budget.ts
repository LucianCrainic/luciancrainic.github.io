import fs from 'node:fs';
import path from 'node:path';

interface Budget {
  label: string;
  limitBytes: number;
  files: string[];
  mode: 'total' | 'largest';
}

const DIST_DIRECTORY = path.join(process.cwd(), 'dist');

function listFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolutePath = path.join(directory, entry.name);
    return entry.isDirectory() ? listFiles(absolutePath) : [absolutePath];
  });
}

function formatKilobytes(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

if (!fs.existsSync(DIST_DIRECTORY)) {
  throw new Error('Performance budget check requires a completed Astro build in dist/.');
}

/**
 * Chunks loaded on demand after the page is interactive. They are budgeted separately so the
 * initial JavaScript budget keeps guarding what every visitor downloads up front.
 */
const DEFERRED_CHUNK_PREFIXES = [
  'workspace-scene-renderer.',
  'cluster-scene-renderer.',
  // three.js and src/lib/pixel-scene, named by manualChunks in astro.config.mjs.
  'pixel-scene.'
] as const;
const isDeferredChunk = (file: string): boolean =>
  DEFERRED_CHUNK_PREFIXES.some((prefix) => path.basename(file).startsWith(prefix));

const files = listFiles(DIST_DIRECTORY);
const htmlFiles = files.filter((file) => file.endsWith('.html'));
const javascriptFiles = files.filter((file) => file.endsWith('.js'));
const budgets: Budget[] = [
  {
    label: 'Initial client JavaScript',
    limitBytes: 40 * 1024,
    files: javascriptFiles.filter((file) => !isDeferredChunk(file)),
    mode: 'total'
  },
  {
    label: 'Deferred 3D scene JavaScript',
    limitBytes: 600 * 1024,
    files: javascriptFiles.filter(isDeferredChunk),
    mode: 'total'
  },
  {
    label: 'Total emitted CSS',
    limitBytes: 176 * 1024,
    files: files.filter((file) => file.endsWith('.css')),
    mode: 'total'
  },
  {
    label: 'Largest generated HTML document',
    limitBytes: 180 * 1024,
    files: htmlFiles,
    mode: 'largest'
  }
];

const failures: string[] = [];

for (const budget of budgets) {
  const sizes = budget.files.map((file) => fs.statSync(file).size);
  const actual =
    budget.mode === 'total' ? sizes.reduce((sum, size) => sum + size, 0) : Math.max(0, ...sizes);
  const status = actual <= budget.limitBytes ? 'PASS' : 'FAIL';
  console.log(
    `${status} ${budget.label}: ${formatKilobytes(actual)} / ${formatKilobytes(budget.limitBytes)}`
  );

  if (actual > budget.limitBytes) {
    failures.push(
      `${budget.label} is ${formatKilobytes(actual)}, above its ${formatKilobytes(budget.limitBytes)} budget.`
    );
  }
}

const inlineScriptSizes = htmlFiles.map((file) => {
  const html = fs.readFileSync(file, 'utf8');
  const scriptPattern = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let bytes = 0;

  for (const match of html.matchAll(scriptPattern)) {
    const attributes = match[1] ?? '';
    if (/\bsrc\s*=/i.test(attributes) || /application\/ld\+json/i.test(attributes)) continue;
    bytes += Buffer.byteLength(match[2] ?? '');
  }

  return bytes;
});

const largestInlineScriptPayload = Math.max(0, ...inlineScriptSizes);
const inlineScriptLimit = 32 * 1024;
const inlineScriptStatus = largestInlineScriptPayload <= inlineScriptLimit ? 'PASS' : 'FAIL';
console.log(
  `${inlineScriptStatus} Largest inline JavaScript payload: ${formatKilobytes(largestInlineScriptPayload)} / ${formatKilobytes(inlineScriptLimit)}`
);

if (largestInlineScriptPayload > inlineScriptLimit) {
  failures.push(
    `Largest inline JavaScript payload is ${formatKilobytes(largestInlineScriptPayload)}, above its ${formatKilobytes(inlineScriptLimit)} budget.`
  );
}

if (failures.length > 0) {
  throw new Error(`Performance budgets failed:\n- ${failures.join('\n- ')}`);
}
