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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { evidenceUrl, evidenceStageLabel } from "@/lib/orders/data";
import { Upload, FileText, AlertCircle, CheckCircle, Copy, Check, RefreshCw } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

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

const stageOptions = [
  { value: "pack", label: "Kemas (Pack)" },
  { value: "ship", label: "Kirim (Ship)" },
  { value: "deliver", label: "Antar (Deliver)" },
  { value: "receive", label: "Terima (Receive)" },
] as const;

const defaultStageByActor = (actorAddress?: string): EvidenceRow["stage"] => {
  if (!actorAddress) return "pack";
  return "pack";
};

export function EvidenceList({
  evidence,
  onUpload,
  onTxAttached,
  actorAddress,
}: EvidenceListProps) {
  const { toast } = useToast();
  const [uploadStage, setUploadStage] = useState<EvidenceRow["stage"]>(defaultStageByActor(actorAddress));
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      toast({ title: "Bukti terunggah", description: file.name });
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
      toast({ title: "Tx hash tersimpan", description: txHash });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan tx hash");
    } finally {
      setTxPending((prev) => ({ ...prev, [evidenceId]: false }));
    }
  }

  const txRegex = /^0x[0-9a-fA-F]{64}$/;

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="text-base font-semibold">Bukti Pengiriman</CardTitle>
        <CardDescription className="text-sm">
          File disimpan di penyimpanan privat server. SHA-256 dipakai pada transaksi pack/ship/deliver.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-0 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-end">
          <div className="flex-1 min-w-[140px]">
            <Label htmlFor="evidence-stage" className="text-xs font-medium text-muted-foreground mb-1 block">
              Tahap
            </Label>
            <Select value={uploadStage} onValueChange={(v) => { if (v) setUploadStage(v); }}>
              <SelectTrigger id="evidence-stage" className="h-8 text-sm">
                <SelectValue placeholder="Pilih tahap" />
              </SelectTrigger>
              <SelectContent>
                {stageOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex-1 min-w-[200px]">
            <Label htmlFor="evidence-file" className="text-xs font-medium text-muted-foreground mb-1 block">
              File
            </Label>
            <div className="relative">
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
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 text-xs text-muted-foreground">
                  <FileText className="h-3 w-3" />
                  {file.name}
                </div>
              )}
            </div>
          </div>
          <div className="flex gap-2 sm:flex-none">
            <Button onClick={handleUpload} disabled={uploading || !file || !actorAddress} className="h-8">
              {uploading ? <Upload className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Unggah
            </Button>
          </div>
        </div>

        {error && (
          <Alert variant="destructive" className="text-sm">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Gagal</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[110px]">Tahap</TableHead>
                <TableHead>File</TableHead>
                <TableHead className="w-[140px]">SHA-256</TableHead>
                <TableHead className="w-[180px]">Tx On-chain</TableHead>
                <TableHead className="w-[100px]">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {evidence.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-6 text-muted-foreground">
                    Belum ada bukti. Unggah file di atas terlebih dahulu.
                  </TableCell>
                </TableRow>
              ) : (
                evidence.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Badge variant="secondary" className="text-xs px-2 py-0.5">
                        {evidenceStageLabel(row.stage)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      <Link
                        href={evidenceUrl(row)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-4 hover:text-primary"
                      >
                        {row.file_name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-xs font-mono text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <span>{row.sha256.slice(0, 16)}…</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-5 w-5 p-0"
                          onClick={() => {
                            navigator.clipboard.writeText(row.sha256);
                            toast({ title: "Disalin", description: "SHA-256" });
                          }}
                          aria-label="Salin SHA-256"
                        >
                          <Copy className="h-3 w-3" />
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell>
                      {row.on_chain_tx ? (
                        <div className="flex items-center gap-1">
                          <Link
                            href={row.on_chain_tx}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-primary underline underline-offset-4"
                          >
                            Lihat di jaringan
                          </Link>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-5 w-5 p-0"
                            onClick={() => {
                              navigator.clipboard.writeText(row.on_chain_tx ?? "");
                              toast({ title: "Disalin", description: "Tx hash" });
                            }}
                            aria-label="Salin tx hash"
                          >
                            <Copy className="h-3 w-3" />
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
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
                            className="text-xs h-7 w-36"
                          />
                          <Button
                            size="sm"
                            disabled={txPending[row.id] || !txRegex.test((txInputs[row.id] ?? "").trim())}
                            onClick={() => attachTx(row.id, (txInputs[row.id] ?? "").trim())}
                          >
                            {txPending[row.id] ? (
                              <RefreshCw className="h-3 w-3 animate-spin" />
                            ) : (
                              <Check className="h-3 w-3" />
                            )}
                          </Button>
                        </div>
                      ) : row.on_chain_tx ? (
                        <CheckCircle className="h-4 w-4 text-success" />
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
