/**
 * Zero-dependency helper for launching Apple AR Quick Look on iOS/iPadOS Safari
 * without pulling Three.js / GLTFExporter into lightweight UI bundles.
 */
export function triggerAppleQuickLook(usdzUrl: string, previewImageUrl?: string) {
  const link = document.createElement('a');
  link.setAttribute('rel', 'ar');
  const img = document.createElement('img');
  if (previewImageUrl) {
    img.src = previewImageUrl;
  }
  img.style.width = '0px';
  img.style.height = '0px';
  link.appendChild(img);
  link.href = usdzUrl;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
  }, 100);
}
