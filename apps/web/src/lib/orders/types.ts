export type EvidenceStage = "pack" | "ship" | "deliver" | "receive";

export const EVIDENCE_STAGES: EvidenceStage[] = ["pack", "ship", "deliver", "receive"];

export interface OrderMetadataRow {
  order_id: number;
  buyer_address: string;
  seller_address: string;
  warehouse_address: string;
  courier_address: string;
  item_name: string;
  item_description: string | null;
  item_category: string | null;
  amount_wei: string;
  recipient_name: string;
  recipient_phone: string | null;
  address_line: string;
  city: string | null;
  province: string | null;
  postal_code: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderEvidenceRow {
  id: number;
  order_id: number;
  stage: EvidenceStage;
  uploader_address: string;
  file_name: string;
  file_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  sha256: string;
  on_chain_tx: string | null;
  created_at: string;
}

export interface NewOrderMetadataInput {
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
}

export function isAddress(value: unknown): value is string {
  return typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value.trim());
}

export function isStage(value: unknown): value is EvidenceStage {
  return typeof value === "string" && (EVIDENCE_STAGES as string[]).includes(value);
}

export function isPositiveInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

export function isUintString(value: unknown): value is string {
  return typeof value === "string" && /^[0-9]+$/.test(value) && value !== "0";
}
