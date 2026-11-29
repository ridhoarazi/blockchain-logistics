"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@/lib/wallet";
import { formatEther } from "ethers";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  fetchMetadataOne,
  fetchEvidence,
  uploadEvidence as _uploadEvidence,
  attachEvidenceTx as _attachEvidenceTx,
} from "@/lib/orders/data";
import type { OrderEvidenceRow, OrderMetadataRow } from "@/lib/orders/types";
import { OrderActions } from "@/components/orders/order-actions";
import { EvidenceList } from "@/components/orders/evidence";
import { Timeline } from "@/components/orders/timeline";
import { getStatusColor, getStatusLabel, OrderStatus } from "@/lib/abi";
import {
  AlertCircle,
  RefreshCw,
  Wallet,
  MapPin,
  Package,
  Copy,
} from "lucide-react";
import { cn } from "cn";
import { useToast } from "@/components/ui/use-toast";

type OnChainOrder = {
  buyer: string;
  seller: string;
  warehouse: string;
  courier: string;
  amount: bigint;
  status: number;
  evidenceHash: string;
};

function short(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

const parties = [
  { role: "Pembeli", key: "buyer" as const },
  { role: "Penjual", key: "seller" as const },
  { role: "Gudang", key: "warehouse" as const },
  { role: "Kurir", key: "courier" as const },
] as const;

export default function OrderDetail({ orderId }: { orderId: number }) {
  const { contract, address, isConnected, hasWallet } = useWallet();
  const { toast } = useToast();
  const [order, setOrder] = useState<OnChainOrder | null>(null);
  const [meta, setMeta] = useState<OrderMetadataRow | null>(null);
  const [evidence, setEvidence] = useState<OrderEvidenceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const actorOf = (order: OnChainOrder | null): "buyer" | "seller" | "warehouse" | "courier" | null => {
    if (!order || !address) return null;
    const a = address.toLowerCase();
    if (a === order.buyer.toLowerCase()) return "buyer";
    if (a === order.seller.toLowerCase()) return "seller";
    if (a === order.warehouse.toLowerCase()) return "warehouse";
    if (a === order.courier.toLowerCase()) return "courier";
    return null;
  };

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!contract || !address || !isConnected) {
        setLoading(false);
        return;
      }
      try {
        const [raw, m, ev] = await Promise.all([
          contract.getOrder(orderId),
          fetchMetadataOne(orderId).catch(() => null),
          fetchEvidence(orderId).catch(() => []),
        ]);
        if (cancelled) return;
        setOrder({
          buyer: raw.buyer,
          seller: raw.seller,
          warehouse: raw.warehouse,
          courier: raw.courier,
          amount: raw.amount,
          status: Number(raw.status),
          evidenceHash: raw.evidenceHash,
        });
        setMeta(m);
        setEvidence(ev);
        setError(null);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Gagal memuat detail order");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [contract, address, isConnected, orderId]);

  async function handleUpload(stage: "pack" | "ship" | "deliver" | "receive", file: File) {
    if (!address) {
      setError("Wallet belum terhubung.");
      return;
    }
    try {
      const row = await _uploadEvidence({
        orderId,
        stage,
        file,
        uploaderAddress: address,
      });
      toast({ title: "Bukti terunggah", description: `${row.file_name} (hash ${row.sha256.slice(0, 10)}…)` });
      setEvidence((prev) => [...prev, row]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengunggah bukti");
    }
  }

  async function attachTx(evidenceId: number, txHash: string) {
    try {
      await _attachEvidenceTx(evidenceId, txHash);
      toast({ title: "Tx hash tersimpan", description: txHash });
      setEvidence((prev) => prev.map((r) => (r.id === evidenceId ? { ...r, on_chain_tx: txHash } : r)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan tx hash");
    }
  }

  if (!hasWallet) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Alert variant="destructive" className="max-w-md">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Wallet tidak terdeteksi</AlertTitle>
          <AlertDescription>Install MetaMask lalu muat ulang halaman.</AlertDescription>
        </Alert>
      </div>
    );
  }
  if (!isConnected) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Alert className="max-w-md">
          <Wallet className="h-4 w-4" />
          <AlertTitle>Hubungkan Wallet</AlertTitle>
          <AlertDescription>Konektifkan MetaMask untuk melihat detail dan menandatangani transaksi.</AlertDescription>
        </Alert>
      </div>
    );
  }

  const evidenceHashes = evidence.reduce((acc, e) => {
    if (e.sha256 && !e.on_chain_tx) {
      const stage = e.stage as "pack" | "ship" | "deliver" | "receive";
      acc[stage] = e.sha256;
    }
    return acc;
  }, {} as Record<string, string>);

  return (
    <div className="min-h-screen bg-background">
      {order === null && loading ? (
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          <Alert>
            <RefreshCw className="h-4 w-4 animate-spin" />
            <AlertTitle>Memuat detail order…</AlertTitle>
          </Alert>
        </main>
      ) : (
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          {!order ? (
            <div className="text-center py-10">
              <p className="text-muted-foreground">Order tidak tersedia atau gagal dimuat.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-6">
                <div>
                  <Link href="/dashboard/orders" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-2">
                    <Package className="h-3.5 w-3.5" />
                    Kembali ke Daftar
                  </Link>
                  <h1 className="text-[28px] font-semibold tracking-tight">Order #{orderId}</h1>
                  <p className="mt-1 text-muted-foreground text-sm">Data transaksi dari smart contract (on-chain); metadata tambahan dari MySQL.</p>
                </div>
              </div>

              {error && (
                <Alert variant="destructive" className="mb-6">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Error</AlertTitle>
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
                <div className="space-y-6">
                  <Card className="shadow-sm">
                    <CardContent className="pt-6">
                      <div className="flex items-center justify-between gap-3 mb-4">
                        <div>
                          <span className="text-sm text-muted-foreground">Status</span>
                          <p className="text-lg font-medium mt-0.5">{getStatusLabel(order.status)}</p>
                        </div>
                        <Badge variant="secondary" className={cn(getStatusColor(order.status), "text-sm px-3 py-1")}>
                          {getStatusLabel(order.status)}
                        </Badge>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        Escrow: <span className="font-mono font-medium">{formatEther(order.amount)} ETH</span> ditahan kontrak sampai konfirmasi atau refund.
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="shadow-sm">
                    <CardHeader>
                      <CardTitle className="text-base font-semibold">Timeline Pengiriman</CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <Timeline
                        currentStatus={order.status}
                        evidenceHashes={evidenceHashes}
                        cancelled={order.status === OrderStatus.Cancelled}
                      />
                    </CardContent>
                  </Card>

                  {meta && (
                    <Card className="shadow-sm">
                      <CardHeader>
                        <CardTitle className="text-base font-semibold">Detail Barang & Pengiriman</CardTitle>
                      </CardHeader>
                      <CardContent className="pt-0 space-y-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <span className="text-xs text-muted-foreground block mb-0.5">Barang</span>
                            <p className="font-medium">{meta.item_name}</p>
                          </div>
                          <div>
                            <span className="text-xs text-muted-foreground block mb-0.5">Kategori</span>
                            <p>{meta.item_category ?? "—"}</p>
                          </div>
                          <div>
                            <span className="text-xs text-muted-foreground block mb-0.5">Penerima</span>
                            <p className="font-medium">{meta.recipient_name}</p>
                          </div>
                          <div>
                            <span className="text-xs text-muted-foreground block mb-0.5">Telepon</span>
                            <p>{meta.recipient_phone ?? "—"}</p>
                          </div>
                        </div>
                        <div>
                          <span className="text-xs text-muted-foreground block mb-0.5">Alamat</span>
                          <div className="flex items-start gap-2 text-sm">
                            <MapPin className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                            <p>
                              {meta.address_line}{meta.city ? `, ${meta.city}` : ""}{meta.province ? `, ${meta.province}` : ""}{meta.postal_code ? ` ${meta.postal_code}` : ""}
                            </p>
                          </div>
                        </div>
                        {meta.notes && (
                          <div>
                            <span className="text-xs text-muted-foreground block mb-0.5">Catatan</span>
                            <p className="text-sm">{meta.notes}</p>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  )}

                  <OrderActions
                    orderId={orderId}
                    order={order}
                    actor={actorOf(order)}
                    evidence={evidence}
                  />

                  <EvidenceList
                    orderId={orderId}
                    evidence={evidence}
                    onUpload={handleUpload}
                    onTxAttached={attachTx}
                    actorAddress={address ?? undefined}
                  />
                </div>

                <aside className="hidden lg:block">
                  <div className="sticky top-24 space-y-4">
                    <Card className="shadow-sm">
                      <CardHeader>
                        <CardTitle className="text-base font-semibold">Pihak Terlibat</CardTitle>
                      </CardHeader>
                      <CardContent className="pt-0 space-y-3">
                        {parties.map(({ role, key }) => (
                          <div key={key} className="flex items-center justify-between gap-3 py-2 border-t border-border first:border-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-muted-foreground w-20">{role}</span>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-sm">{short(order[key])}</span>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 p-0"
                                  onClick={() => {
                                    navigator.clipboard.writeText(order[key]);
                                    toast({ title: "Disalin", description: `${role} address` });
                                  }}
                                  aria-label={`Salin alamat ${role}`}
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                            {actorOf(order) === key && (
                              <Badge variant="secondary" className="text-xs px-2 py-0.5">
                                Anda
                              </Badge>
                            )}
                          </div>
                        ))}
                      </CardContent>
                    </Card>

                    <Card className="shadow-sm">
                      <CardHeader>
                        <CardTitle className="text-base font-semibold">Hash Bukti (On-chain)</CardTitle>
                      </CardHeader>
                      <CardContent className="pt-0">
                        <div className="flex items-center justify-between gap-3">
                          <code className="font-mono text-sm text-muted-foreground break-all flex-1">{order.evidenceHash || "0x"}</code>
                          {order.evidenceHash && order.evidenceHash !== "0x" && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 p-0"
                              onClick={() => {
                                navigator.clipboard.writeText(order.evidenceHash);
                                toast({ title: "Disalin", description: "Evidence hash" });
                              }}
                              aria-label="Salin evidence hash"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </aside>
              </div>
            </>
          )}
        </main>
      )}
    </div>
  );
}
