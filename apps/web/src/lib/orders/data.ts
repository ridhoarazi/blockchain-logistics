import {
  isAddress,
  isStage,
  type EvidenceStage,
  type OrderEvidenceRow,
  type OrderMetadataRow,
} from "@/lib/orders/types";

export function baseUrl(): string {
  return typeof window === "undefined" ? "" : window.location.origin;
}

/** GET /api/orders?ids=1,2,3 → Map order_id => metadata */
export async function fetchMetadata(ids: number[]): Promise<Map<number, OrderMetadataRow>> {
  const map = new Map<number, OrderMetadataRow>();
  if (ids.length === 0) return map;
  const res = await fetch(`${baseUrl()}/api/orders?ids=${ids.join(",")}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Gagal membaca metadata (${res.status}).`);
  const rows = (await res.json()) as OrderMetadataRow[];
  for (const row of rows) map.set(row.order_id, row);
  return map;
}

/** GET /api/orders/[id] → metadata tunggal */
export async function fetchMetadataOne(orderId: number): Promise<OrderMetadataRow | null> {
  const res = await fetch(`${baseUrl()}/api/orders/${orderId}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Gagal membaca metadata (${res.status}).`);
  const body = (await res.json()) as { metadata: OrderMetadataRow | null; evidence: OrderEvidenceRow[] };
  return body.metadata ?? null;
}

/** GET /api/orders/[id] → semua bukti milik order */
export async function fetchEvidence(orderId: number): Promise<OrderEvidenceRow[]> {
  const res = await fetch(`${baseUrl()}/api/orders/${orderId}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Gagal membaca bukti (${res.status}).`);
  const body = (await res.json()) as { metadata: OrderMetadataRow | null; evidence: OrderEvidenceRow[] };
  return body.evidence ?? [];
}

/** POST /api/orders — simpan metadata setelah buy() on-chain berhasil. */
export async function insertMetadata(input: {
  order_id: number;
  buyer_address: string;
  seller_address: string;
  warehouse_address: string;
  courier_address: string;
  item_name: string;
  item_description?: string | null;
  item_category?: string | null;
  amount_wei: string;
  recipient_name: string;
  recipient_phone?: string | null;
  address_line: string;
  city?: string | null;
  province?: string | null;
  postal_code?: string | null;
  notes?: string | null;
}): Promise<void> {
  for (const f of ["buyer_address", "seller_address", "warehouse_address", "courier_address"] as const) {
    if (!isAddress(input[f])) throw new Error(`${f} tidak valid.`);
  }
  const res = await fetch(`${baseUrl()}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Gagal menyimpan metadata (${res.status}).`);
  }
}

/** POST /api/evidence — unggah file bukti ke penyimpanan lokal + simpan metadata. */
export interface UploadEvidenceInput {
  orderId: number;
  stage: EvidenceStage;
  file: File;
  uploaderAddress: string;
}

export async function uploadEvidence(input: UploadEvidenceInput): Promise<OrderEvidenceRow> {
  if (!isStage(input.stage)) throw new Error("Stage bukti tidak valid.");
  if (!isAddress(input.uploaderAddress)) throw new Error("Alamat pengunggah tidak valid.");

  const form = new FormData();
  form.append("orderId", String(input.orderId));
  form.append("stage", input.stage);
  form.append("uploaderAddress", input.uploaderAddress.trim());
  form.append("file", input.file);

  const res = await fetch(`${baseUrl()}/api/evidence`, { method: "POST", body: form });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Gagal mengunggah bukti (${res.status}).`);
  }
  return (await res.json()) as OrderEvidenceRow;
}

/** PATCH /api/evidence/[id] — catat tx hash setelah transaksi on-chain berhasil. */
export async function attachEvidenceTx(evidenceId: number, txHash: string): Promise<void> {
  if (!Number.isInteger(evidenceId) || evidenceId <= 0) throw new Error("ID bukti tidak valid.");
  if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) throw new Error("Hash transaksi tidak valid.");
  const res = await fetch(`${baseUrl()}/api/evidence/${evidenceId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ on_chain_tx: txHash }),
  });
  if (!res.ok) throw new Error(`Gagal mencatat tx hash bukti (${res.status}).`);
}

/** URL publik file bukti (disediakan server melalui folder public). */
export function evidenceUrl(row: OrderEvidenceRow): string {
  return row.file_path.startsWith("http") ? row.file_path : `${baseUrl()}${row.file_path}`;
}

export function evidenceStageLabel(stage: EvidenceStage): string {
  const labels: Record<EvidenceStage, string> = {
    pack: "Bukti packing",
    ship: "Bukti pengiriman",
    deliver: "Bukti penerimaan (kurir)",
    receive: "Bukti penerimaan (buyer)",
  };
  return labels[stage];
}
