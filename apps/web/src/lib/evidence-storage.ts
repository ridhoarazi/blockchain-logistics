/**
 * Penyimpanan file bukti — DI LUAR folder public/.
 *
 * File disimpan di `apps/web/storage/order-evidence/<orderId>/<file>` sehingga
 * TIDAK dapat diakses lewat URL statis Next.js. Akses hanya lewat route
 * `GET /api/evidence/file/[id]` yang memeriksa sesi + keanggotaan pihak order.
 */
import path from "node:path";

/** Root direktori penyimpanan (absolut). */
export function evidenceRoot(): string {
  return path.join(process.cwd(), "storage", "order-evidence");
}

/** Path fisik relatif (dari root apps/web) untuk file baru. */
export function relativeStoragePath(orderId: number, fileName: string): string {
  return path.posix.join("storage", "order-evidence", String(orderId), fileName);
}

/**
 * Resolusi `file_path` di DB menjadi path absolut yang aman.
 *
 * Mendukung dua format:
 *   - baru : `storage/order-evidence/<id>/<file>` (relatif ke apps/web)
 *   - lama : `/uploads/order-evidence/<id>/<file>` (relatif ke public/)
 *
 * Path di-normalisasi dan wajib berada di dalam root penyimpanan yang sah;
 * bila keluar (path traversal) mengembalikan null.
 */
export function resolveEvidencePath(filePath: string): string | null {
  const trimmed = filePath.replace(/^\/+/, "");
  const isLegacy = trimmed.startsWith("uploads/");
  const base = isLegacy
    ? path.join(process.cwd(), "public")
    : path.join(process.cwd());
  const absolute = path.resolve(base, trimmed);

  const allowedRoots = [
    path.resolve(evidenceRoot()),
    path.resolve(path.join(process.cwd(), "public", "uploads")),
  ];
  const inside = allowedRoots.some(
    (root) => absolute === root || absolute.startsWith(root + path.sep)
  );
  return inside ? absolute : null;
}

/** URL route penyajian file bukti (dipakai di respons API / UI). */
export function evidenceFileUrl(id: number): string {
  return `/api/evidence/file/${id}`;
}
