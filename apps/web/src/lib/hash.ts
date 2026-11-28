/** Hash SHA-256 file di browser (Web Crypto) → "0x" + 64 hex, cocok untuk bytes32. */
export async function sha256Blob(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return toHex(new Uint8Array(digest));
}

export function toHex(bytes: Uint8Array): string {
  let out = "0x";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

export function isBytes32Hex(value: string): boolean {
  return /^0x[0-9a-fA-F]{64}$/.test(value);
}

export function sanitizeFileName(name: string): string {
  const base = name.normalize("NFKD").replace(/[^\w.\-]+/g, "_");
  return base.slice(-120) || "evidence";
}
