/** Save `blob` as a file on the user's device. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  // Later, so the browser has started reading it.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
