// Client-side image preparation for product uploads.
//
// Photos straight from a phone are 3–8 MB and 4000 px wide, which is wasteful
// to upload and store. Everything is decoded, scaled to fit a square of
// MAX_EDGE and re-encoded before it leaves the browser.

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
// Each product image may be at most 2 MB (the server checks the same limit).
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_FILE_BYTES = MAX_IMAGE_BYTES;
const MAX_EDGE = 1400;
// What we send after resizing stays under the server's 2 MB limit.
const MAX_DATA_BYTES = 1_900_000;

export function imageAcceptAttribute() {
  return ACCEPTED.join(',');
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('That file could not be read.'));
    reader.readAsDataURL(file);
  });
}

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      // "from-image" respects the EXIF rotation phones write into photos.
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      /* fall through to the <img> path */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('That file is not a readable image.'));
      el.src = url;
    });
    return { width: img.naturalWidth, height: img.naturalHeight, source: img };
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

function draw(image, scale) {
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  // JPEG has no alpha channel: flatten onto white so nothing turns black.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image.source || image, 0, 0, width, height);
  return { canvas, width, height };
}

function encodedBytes(dataUrl) {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Math.floor((base64.length * 3) / 4);
}

/**
 * Validate, resize and encode a picked file.
 * Returns a data URL ready to POST to /seller/products/image.
 */
export async function prepareImageForUpload(file, { maxEdge = MAX_EDGE } = {}) {
  if (!file) throw new Error('Choose an image file to upload.');
  if (!ACCEPTED.includes(file.type)) throw new Error('Upload a JPG, PNG or WebP image.');
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`This image is ${(file.size / 1024 / 1024).toFixed(1)} MB. Images must be 2 MB or smaller.`);
  }

  const image = await decode(file);
  if (!image.width || !image.height) throw new Error('That file is not a readable image.');

  // Banners are wide (1920 px); products fit a 1400 px square.
  const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
  const { canvas } = draw(image, scale);

  // PNGs keep their transparency; photos become JPEG, which is far smaller.
  if (file.type === 'image/png') {
    const png = canvas.toDataURL('image/png');
    if (encodedBytes(png) <= MAX_DATA_BYTES) return png;
  }

  for (const quality of [0.85, 0.72, 0.6]) {
    const jpg = canvas.toDataURL('image/jpeg', quality);
    if (encodedBytes(jpg) <= MAX_DATA_BYTES) return jpg;
  }

  // Still too big at the smallest quality: shrink the pixels and retry once.
  const smaller = draw(image, scale * 0.7);
  return smaller.canvas.toDataURL('image/jpeg', 0.7);
}

export { readAsDataUrl };