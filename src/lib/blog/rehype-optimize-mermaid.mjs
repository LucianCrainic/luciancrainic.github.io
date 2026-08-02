import svgToDataUri from 'mini-svg-data-uri';
import { optimize } from 'svgo';

const svgDataPrefix = 'data:image/svg+xml,';

function optimizeSvgDataUri(value, srcset = false) {
  if (typeof value !== 'string' || !value.startsWith(svgDataPrefix)) return value;

  const svg = decodeURIComponent(value.slice(svgDataPrefix.length));
  const optimized = optimize(svg, { multipass: true }).data;
  return srcset ? svgToDataUri.toSrcset(optimized) : svgToDataUri(optimized);
}

function visit(node) {
  if (
    node?.type === 'element' &&
    node.tagName === 'picture' &&
    node.children?.some((child) => String(child.properties?.id).startsWith('mermaid'))
  ) {
    node.properties = {
      ...node.properties,
      className: ['mermaid-diagram'],
      dataMermaidPicture: ''
    };
  }

  if (node?.type === 'element' && String(node.properties?.id).startsWith('mermaid')) {
    if (node.tagName === 'img') {
      node.properties.src = optimizeSvgDataUri(node.properties.src);
    } else if (node.tagName === 'source') {
      node.properties.srcset = optimizeSvgDataUri(node.properties.srcset, true);
    }
  }

  if (Array.isArray(node?.children)) {
    for (const child of node.children) visit(child);
  }
}

/** Minify the light and dark Mermaid SVG data images after build-time rendering. */
export default function rehypeOptimizeMermaid() {
  return (tree) => visit(tree);
}
