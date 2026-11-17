// Code 39 barcode — scannable by handheld scanners, alphanumeric, no dependency.
// Each character is nine elements (bar/space) encoded as a 12-module bit string,
// where a wide element is two modules. "1" is a bar module, "0" a space module.
const PATTERNS = {
  0: '101001101101',
  1: '110100101011',
  2: '101100101011',
  3: '110110010101',
  4: '101001101011',
  5: '110100110101',
  6: '101100110101',
  7: '101001011011',
  8: '110100101101',
  9: '101100101101',
  A: '110101001011',
  B: '101101001011',
  C: '110110100101',
  D: '101011001011',
  E: '110101100101',
  F: '101101100101',
  G: '101010011011',
  H: '110101001101',
  I: '101101001101',
  J: '101011001101',
  K: '110101010011',
  L: '101101010011',
  M: '110110101001',
  N: '101011010011',
  O: '110101101001',
  P: '101101101001',
  Q: '101010110011',
  R: '110101011001',
  S: '101101011001',
  T: '101011011001',
  U: '110010101011',
  V: '100110101011',
  W: '110011010101',
  X: '100101101011',
  Y: '110010110101',
  Z: '100110110101',
  '-': '100101011011',
  '.': '110010101101',
  ' ': '100110101101',
  $: '100100100101',
  '/': '100100101001',
  '+': '100101001001',
  '%': '101001001001',
  '*': '100101101101',
};

// Code 39 only encodes this set; anything else becomes a dash so the barcode
// still scans and the human-readable text stays recognisable.
export function barcodeValue(value) {
  return String(value ?? '')
    .toUpperCase()
    .replace(/#/g, '')
    .replace(/[^0-9A-Z\-. $/+%]/g, '-')
    .trim()
    .slice(0, 40);
}

export function code39(value) {
  const text = barcodeValue(value);
  if (!text) return { text: '', bars: [], modules: 0 };

  const sequence = `*${text}*`;
  let bits = '';
  for (let i = 0; i < sequence.length; i += 1) {
    bits += PATTERNS[sequence[i]] || PATTERNS['-'];
    if (i < sequence.length - 1) bits += '0';
  }

  const bars = [];
  let start = -1;
  for (let i = 0; i < bits.length; i += 1) {
    if (bits[i] === '1' && start === -1) start = i;
    else if (bits[i] === '0' && start !== -1) {
      bars.push({ x: start, width: i - start });
      start = -1;
    }
  }
  if (start !== -1) bars.push({ x: start, width: bits.length - start });

  return { text, bars, modules: bits.length };
}

/** Returns an SVG string, or '' when there is nothing encodable. */
export function barcodeSvg(value, { height = 56, unit = 1.6, quiet = 10 } = {}) {
  const { text, bars, modules } = code39(value);
  if (!bars.length) return '';
  const total = modules + quiet * 2;
  const width = total * unit;
  const rects = bars
    .map((bar) => `<rect x="${(bar.x + quiet) * unit}" y="0" width="${bar.width * unit}" height="${height}"/>`)
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
    `viewBox="0 0 ${width} ${height}" role="img" aria-label="${text}" shape-rendering="crispEdges">` +
    `<rect width="${width}" height="${height}" fill="#fff"/>` +
    `<g fill="#000">${rects}</g></svg>`
  );
}
