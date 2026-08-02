const alertKinds = {
  CAUTION: 'Caution',
  IMPORTANT: 'Important',
  NOTE: 'Note',
  TIP: 'Tip',
  WARNING: 'Warning'
};

const replayableAnimationTitle = 'replayable-animation';

function firstParagraph(node) {
  return node.children?.find((child) => child?.type === 'element' && child.tagName === 'p');
}

function transformAlert(node) {
  if (node?.type !== 'element' || node.tagName !== 'blockquote') return;

  const paragraph = firstParagraph(node);
  const marker = paragraph?.children?.find(
    (child) => child?.type === 'text' && child.value.trim().length > 0
  );
  if (!marker) return;

  const match = marker.value.match(
    /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]*\n|[ \t]+|$)/
  );
  if (!match) return;

  const kind = match[1];
  const label = alertKinds[kind];
  marker.value = marker.value.slice(match[0].length);
  paragraph.children = paragraph.children.filter(
    (child) => child.type !== 'text' || child.value.length > 0
  );

  if (paragraph.children.length === 0) {
    node.children.splice(node.children.indexOf(paragraph), 1);
  }

  node.tagName = 'aside';
  node.properties = {
    ...node.properties,
    className: ['article-alert', `article-alert--${kind.toLowerCase()}`],
    role: 'note'
  };
  node.children.unshift({
    type: 'element',
    tagName: 'p',
    properties: { className: ['article-alert__title'] },
    children: [{ type: 'text', value: label }]
  });
}

function markReplayableAnimation(node) {
  if (node?.type !== 'element' || node.tagName !== 'img') return;

  const source = String(node.properties?.src ?? '');
  const title = String(node.properties?.title ?? '')
    .trim()
    .toLowerCase();
  if (!/\.svg(?:[?#]|$)/i.test(source) || title !== replayableAnimationTitle) return;

  const className = Array.isArray(node.properties.className) ? node.properties.className : [];
  node.properties.className = [...className, 'article-svg-animation'];
  delete node.properties.title;
}

function visit(node) {
  transformAlert(node);
  markReplayableAnimation(node);

  if (Array.isArray(node?.children)) {
    for (const child of node.children) visit(child);
  }
}

/** Extend article Markdown with accessible alerts and explicitly replayable SVG animations. */
export default function rehypeArticleElements() {
  return (tree) => visit(tree);
}
