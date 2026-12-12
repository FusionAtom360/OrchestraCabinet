// Template files are stored as base64 text in one Firestore document each (D-008). A Firestore
// document must stay under 1 MiB, so a file is limited to 700 KB of bytes (955,736 characters).
export const TEMPLATE_FILE_MAX_BYTES = 700 * 1024;

export const TEMPLATE_FILE_TOO_LARGE =
  'This file is too large. Template files must be under 700 KB.';

/** The size in bytes of the file that a base64 string encodes. */
export function base64ByteLength(base64: string): number {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

/** A plain message when the file is too large to store, otherwise null. */
export function templateFileError(base64: string): string | null {
  return base64ByteLength(base64) > TEMPLATE_FILE_MAX_BYTES ? TEMPLATE_FILE_TOO_LARGE : null;
}
