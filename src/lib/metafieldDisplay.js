/**
 * Turns a stored metafield value into readable text for the admin, instead of
 * showing Shopify's raw JSON (rich text, lists, measurements, money, links).
 */

const humanize = (key) =>
  String(key || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (c) => c.toUpperCase());

/** Label for a metafield: its Shopify name if known, else its key in words. */
export function metafieldLabel(m, names = {}) {
  return names[`${m.namespace}.${m.key}`] || humanize(m.key);
}

/** Plain text from Shopify rich text JSON (paragraphs, headings, lists). */
export function richTextToPlain(node) {
  if (!node || typeof node !== 'object') return '';
  if (node.type === 'text') return node.value || '';
  const kids = Array.isArray(node.children) ? node.children : [];
  if (node.type === 'list') {
    return kids
      .map((li, i) => `${node.listType === 'ordered' ? `${i + 1}.` : '•'} ${richTextToPlain(li).trim()}`)
      .join('\n');
  }
  const inner = kids.map(richTextToPlain).join(node.type === 'root' ? '\n' : '');
  return node.type === 'link' && node.url ? `${inner} (${node.url})` : inner;
}

const parse = (v) => {
  if (typeof v !== 'string') return v;
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
};

const isGid = (v) => typeof v === 'string' && v.startsWith('gid://shopify/');
const gidKind = (v) => (isGid(v) ? v.split('/')[3] : '');
const refLabel = (gid) =>
  ({ MediaImage: 'Image', GenericFile: 'File', Video: 'Video', Product: 'Product', ProductVariant: 'Variant', Collection: 'Collection', Metaobject: 'Entry', Page: 'Page' }[
    gidKind(gid)
  ] || 'Linked item');

function single(type, value) {
  const base = String(type || '').replace(/^list\./, '');
  if (value === null || value === undefined || value === '') return '';
  if (isGid(value)) return `${refLabel(value)} #${value.split('/').pop()}`;
  if (base === 'boolean') return String(value) === 'true' ? 'Yes' : 'No';
  if (base === 'rich_text_field') return richTextToPlain(parse(value)).trim();
  if (typeof value === 'object') {
    if ('amount' in value) return `${value.currency_code === 'INR' || !value.currency_code ? '₹' : `${value.currency_code} `}${value.amount}`;
    if ('value' in value && 'unit' in value) return `${value.value} ${String(value.unit).toLowerCase().replace(/_/g, ' ')}`;
    if ('value' in value && 'scale_max' in value) return `${value.value} / ${value.scale_max}`;
    if (value.type === 'root') return richTextToPlain(value).trim();
    return JSON.stringify(value);
  }
  return String(value);
}

/**
 * { text, kind } where kind is 'text' | 'long' | 'url' | 'color' | 'tags'.
 * 'tags' carries an array in `items`.
 */
export function formatMetafield(m) {
  const type = String(m.type || '');
  const raw = parse(m.value);
  // Rich text and other JSON can arrive without a type; detect by shape.
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && raw.type === 'root') {
    const text = richTextToPlain(raw).trim();
    return { kind: text.length > 120 || text.includes('\n') ? 'long' : 'text', text };
  }
  if (Array.isArray(raw)) {
    const items = raw.map((v) => single(type, v)).filter(Boolean);
    return { kind: 'tags', items, text: items.join(', ') };
  }
  const text = single(type, raw);
  if (/^https?:\/\//i.test(text) && !text.includes(' ')) return { kind: 'url', text };
  if (/^#[0-9a-f]{3,8}$/i.test(text) || type === 'color') return { kind: 'color', text };
  return { kind: text.length > 120 || text.includes('\n') ? 'long' : 'text', text };
}