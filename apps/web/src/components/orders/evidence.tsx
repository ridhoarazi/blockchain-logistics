"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { uploadEvidence, attachEvidenceTx, evidenceUrl, evidenceStageLabel } from "@/lib/orders/data";
import { Upload, FileText, AlertCircle, CheckCircle } from "lucide-react";

type EvidenceRow = {
  id: number;
  order_id: number;
  stage: "pack" | "ship" | "deliver" | "receive";
  uploader_address: string;
  file_name: string;
  file_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  sha256: string;
  on_chain_tx: string | null;
  created_at: string;
};

interface EvidenceListProps {
  orderId: number;
  evidence: EvidenceRow[];
  onUpload: (stage: EvidenceRow["stage"], file: File) => Promise<void>;
  onTxAttached: (evidenceId: number, txHash: string) => Promise<void>;
  actorAddress?: string;
}

export function EvidenceList({
  orderId,
  evidence,
  onUpload,
  onTxAttached,
  actorAddress,
}: EvidenceListProps) {
  const [uploadStage, setUploadStage] = useState<EvidenceRow["stage"]>("pack");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [txPending, setTxPending] = useState<Record<number, boolean>>({});
  const [txInputs, setTxInputs] = useState<Record<number, string>>({});

  async function handleUpload() {
    if (!file) {
      setError("Pilih file terlebih dahulu.");
      return;
    }
    if (!actorAddress) {
      setError("Wallet belum terhubung.");
      return;
    }
    setError(null);
    setUploading(true);
    try {
      await onUpload(uploadStage, file);
      setFile(null);
      setNotice("Bukti berhasil diunggah.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengunggah bukti");
    } finally {
      setUploading(false);
    }
  }

  async function attachTx(evidenceId: number, txHash: string) {
    setError(null);
    setTxPending((prev) => ({ ...prev, [evidenceId]: true }));
    try {
      await onTxAttached(evidenceId, txHash);
      setTxInputs((prev) => ({ ...prev, [evidenceId]: "" }));
      setNotice("Tx hash bukti tersimpan di database.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan tx hash");
    } finally {
      setTxPending((prev) => ({ ...prev, [evidenceId]: false }));
    }
  }

  const txRegex = /^0x[0-9a-fA-F]{64}$/;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Bukti Pengiriman</CardTitle>
        <CardDescription>
          File disimpan di penyimpanan lokal server (order #{orderId}). Metadata +
          SHA-256 disimpan di MySQL; hash dipakai pada transaksi pack/ship/deliver.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-4 space-y-4">
        <div className="grid gap-3 sm:grid-cols-4 items-end">
          <div>
            <Label htmlFor="evidence-stage">Stage</Label>
            <select
              id="evidence-stage"
              value={uploadStage}
              onChange={(e) => setUploadStage(e.target.value as EvidenceRow["stage"])}
              className="w-full rounded-md border border-input bg-background px-2 text-sm"
            >
              <option value="pack">Packing</option>
              <option value="ship">Pengiriman</option>
              <option value="deliver">Pengantaran</option>
              <option value="receive">Penerimaan</option>
            </select>
          </div>
          <div className="relative flex flex-col">
            <Label htmlFor="evidence-file">File</Label>
            <input
              id="evidence-file"
              type="file"
              className="block w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/90 cursor-pointer"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
              }}
              accept="image/*,application/pdf"
            />
            {file && (
              <div className="absolute right-2 top-2 flex items-center gap-1 text-xs text-green-600">
                <FileText className="h-3 w-3" /> {file.name}
              </div>
            )}
          </div>
          <div className="col-span-2 sm:col-span-auto flex gap-2">
            <Button onClick={handleUpload} disabled={uploading || !file || !actorAddress}>
              {uploading ? <Upload className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Unggah
            </Button>
          </div>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Gagal</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {notice && (
          <Alert>
            <CheckCircle className="h-4 w-4" />
            <AlertTitle>Berhasil</AlertTitle>
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        )}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Stage</TableHead>
              <TableHead className="text-left">File</TableHead>
              <TableHead className="text-left">Diunggah oleh</TableHead>
              <TableHead className="text-left">SHA-256</TableHead>
              <TableHead className="text-left">Tx Hash On-Chain</TableHead>
              <TableHead className="text-left">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {evidence.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6}>Belum ada bukti. Unggah file di atas terlebih dahulu.</TableCell>
              </TableRow>
            ) : (
              evidence.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <Badge variant="outline">{evidenceStageLabel(row.stage)}</Badge>
                  </TableCell>
                  <TableCell className="text-sm">
                    <Link
                      href={evidenceUrl(row)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-4"
                    >
                      {row.file_name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground font-mono">
                    {row.uploader_address.slice(0, 6)}…{row.uploader_address.slice(-4)}
                  </TableCell>
                  <TableCell className="text-xs font-mono text-muted-foreground">
                    {row.sha256.slice(0, 16)}…
                  </TableCell>
                  <TableCell>
                    {row.on_chain_tx ? (
                      <Link
                        href={row.on_chain_tx}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-primary underline underline-offset-4"
                      >
                        Lihat di jaringan
                      </Link>
                    ) : (
                      <span className="text-xs text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {!row.on_chain_tx && actorAddress ? (
                      <div className="flex items-center gap-1">
                        <Input
                          id={`evidence-tx-${row.id}`}
                          placeholder="0x..."
                          value={txInputs[row.id] ?? ""}
                          onChange={(e) => setTxInputs({ ...txInputs, [row.id]: e.target.value })}
                          className="text-xs h-6 w-40"
                        />
                        <Button
                          size="sm"
                          disabled={
                            txPending[row.id] ||
                            !txRegex.test((txInputs[row.id] ?? "").trim())
                          }
                          onClick={() => attachTx(row.id, (txInputs[row.id] ?? "").trim())}
                        >
                          Simpan
                        </Button>
                      </div>
                    ) : row.on_chain_tx ? (
                      <CheckCircle className="h-4 w-4 text-green-600" />
                    ) : null}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
