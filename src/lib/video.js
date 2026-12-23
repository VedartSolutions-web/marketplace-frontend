// Product video: one per product, MP4 / MOV / WebM, at most 5 MB.
// Sent to the server as a data URL, like images (no resizing).

export const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
export const MAX_VIDEO_BYTES = 5 * 1024 * 1024;

export function videoAcceptAttribute() {
  return VIDEO_TYPES.join(',');
}

export function prepareVideoForUpload(file) {
  if (!file) return Promise.reject(new Error('Choose a video file to upload.'));
  if (!VIDEO_TYPES.includes(file.type)) return Promise.reject(new Error('Upload an MP4, MOV or WebM video.'));
  if (file.size > MAX_VIDEO_BYTES) {
    return Promise.reject(
      new Error(`This video is ${(file.size / 1024 / 1024).toFixed(1)} MB. The video must be 5 MB or smaller.`),
    );
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('That video could not be read.'));
    reader.readAsDataURL(file);
  });
}