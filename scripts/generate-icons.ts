import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

import {
  LDC_LOGO_ACCENT_PATH,
  LDC_LOGO_PRIMARY_PATH,
  LDC_LOGO_VIEW_BOX
} from '../src/components/brand/logo-geometry';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicDirectory = resolve(projectRoot, 'public');

const iconFiles = [
  { name: 'favicon-16x16.png', size: 16 },
  { name: 'favicon-32x32.png', size: 32 },
  { name: 'apple-touch-icon.png', size: 180 },
  { name: 'icon-192.png', size: 192 },
  { name: 'icon-512.png', size: 512 }
] as const;

const faviconSvg = `\
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="92" fill="#111316"/>
  <svg x="36" y="125" width="440" height="262" viewBox="${LDC_LOGO_VIEW_BOX}" preserveAspectRatio="xMidYMid meet">
    <path d="${LDC_LOGO_PRIMARY_PATH}" fill="#f6f6f3" fill-rule="evenodd"/>
    <path d="${LDC_LOGO_ACCENT_PATH}" fill="#8d93ff" fill-rule="evenodd"/>
  </svg>
</svg>
`;

async function generateIcons(): Promise<void> {
  await mkdir(publicDirectory, { recursive: true });
  await writeFile(resolve(publicDirectory, 'favicon.svg'), faviconSvg, 'utf8');

  await Promise.all(
    iconFiles.map(({ name, size }) =>
      sharp(Buffer.from(faviconSvg), { density: 384 })
        .resize(size, size, {
          fit: 'fill',
          kernel: sharp.kernel.lanczos3
        })
        .png({
          adaptiveFiltering: false,
          compressionLevel: 9,
          palette: false
        })
        .toFile(resolve(publicDirectory, name))
    )
  );

  console.log(
    `Generated favicon.svg and ${iconFiles.length} PNG icons from the cleaned LDC geometry.`
  );
}

await generateIcons();
