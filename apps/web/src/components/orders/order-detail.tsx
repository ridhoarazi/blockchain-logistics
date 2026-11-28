"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@/lib/wallet";
import { formatEther } from "ethers";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  fetchMetadataOne,
  fetchEvidence,
  uploadEvidence,
  attachEvidenceTx,
} from "@/lib/orders/data";
import type { OrderEvidenceRow, OrderMetadataRow } from "@/lib/orders/types";
import { OrderActions } from "@/components/orders/order-actions";
import { EvidenceList } from "@/components/orders/evidence";
import { getStatusColor, getStatusLabel } from "@/lib/abi";
import {
  AlertCircle,
  CheckCircle,
  Package,
  RefreshCw,
  Wallet,
} from "lucide-react";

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

export default function OrderDetail({ orderId }: { orderId: number }) {
  const { contract, address, isConnected, hasWallet, connect } = useWallet();
  const [order, setOrder] = useState<OnChainOrder | null>(null);
  const [meta, setMeta] = useState<OrderMetadataRow | null>(null);
  const [evidence, setEvidence] = useState<OrderEvidenceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
      const row = await uploadEvidence({
        orderId,
        stage,
        file,
        uploaderAddress: address,
      });
      setNotice(`Bukti terunggah: ${row.file_name} (hash ${row.sha256.slice(0, 10)}…).`);
      setEvidence((prev) => [...prev, row]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengunggah bukti");
    }
  }

  async function attachTx(evidenceId: number, txHash: string) {
    try {
      await attachEvidenceTx(evidenceId, txHash);
      setNotice("Tx hash bukti tersimpan.");
      setEvidence((prev) => prev.map((r) => (r.id === evidenceId ? { ...r, on_chain_tx: txHash } : r)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan tx hash");
    }
  }

  if (!hasWallet) {
    return (
      <div className="min-h-screen bg-background">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Wallet tidak terdeteksi</AlertTitle>
          <AlertDescription>
            Install MetaMask lalu muat ulang halaman.
          </AlertDescription>
        </Alert>
      </div>
    );
  }
  if (!isConnected) {
    return (
      <div className="min-h-screen bg-background">
        <Alert>
          <Wallet className="h-4 w-4" />
          <AlertTitle>Hubungkan Wallet</AlertTitle>
          <AlertDescription>Konektifkan MetaMask untuk melihat detail dan menandatangani transaksi.</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {order === null && loading ? (
        <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
          <Alert>
            <RefreshCw className="h-4 w-4 animate-spin" />
            <AlertTitle>Memuat detail order…</AlertTitle>
          </Alert>
        </main>
      ) : (
        <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
          {!order ? (
            <div className="text-center py-10">
              <p className="text-muted-foreground">Order tidak tersedia atau gagal dimuat.</p>
            </div>
          ) : (
            <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h1 className="text-3xl font-bold tracking-tight">Order #{orderId}</h1>
                    <p className="mt-1 text-muted-foreground">
                      Data transaksi dari smart contract (on-chain); metadata tambahan dari MySQL.
                    </p>
                  </div>
                  <Link href="/dashboard/orders">
                    <Button variant="outline" size="sm">Kembali ke Daftar</Button>
                  </Link>
                </div>

            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Error</AlertTitle>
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

            <div className="grid gap-4 sm:grid-cols-3">
              <Card>
                <CardHeader>
                  <CardTitle>Status</CardTitle>
                  <CardDescription>{getStatusLabel(order.status)}</CardDescription>
                </CardHeader>
                <CardContent className="pt-4">
                  <Badge variant="secondary" className={getStatusColor(order.status)}>
                    {getStatusLabel(order.status)}
                  </Badge>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Jumlah Escrow</CardTitle>
                  <CardDescription>Ditahan kontrak sampai konfirmasi atau refund.</CardDescription>
                </CardHeader>
                <CardContent className="pt-4">
                  <div className="text-lg font-mono font-medium">
                    {formatEther(order.amount)} ETH
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Aktor</CardTitle>
                  <CardDescription>Alamat yang berwenang untuk setiap langkah.</CardDescription>
                </CardHeader>
                <CardContent className="pt-4 space-y-2">
                  <div className="text-sm">
                    <span className="text-muted-foreground">Penjual:</span><br />
                    <span className="font-mono text-xs">{short(order.seller)}</span>
                  </div>
                  <div className="text-sm">
                    <span className="text-muted-foreground">Gudang:</span><br />
                    <span className="font-mono text-xs">{short(order.warehouse)}</span>
                  </div>
                  <div className="text-sm">
                    <span className="text-muted-foreground">Kurir:</span><br />
                    <span className="font-mono text-xs">{short(order.courier)}</span>
                  </div>
                </CardContent>
              </Card>
            </div>

            {meta && (
              <Card>
                <CardHeader>
                  <CardTitle>Metadata Order (MySQL)</CardTitle>
                  <CardDescription>Data tambahan untuk pengiriman, tidak ada on-chain.</CardDescription>
                </CardHeader>
                <CardContent className="pt-4 grid gap-3 sm:grid-cols-2">
                  <div className="text-sm">
                    <span className="text-muted-foreground block text-xs uppercase">Barang</span>
                    {meta.item_name}
                  </div>
                  <div className="text-sm">
                    <span className="text-muted-foreground block text-xs uppercase">Kategori</span>
                    {meta.item_category ?? "-"}
                  </div>
                  <div className="text-sm">
                    <span className="text-muted-foreground block text-xs uppercase">Penerima</span>
                    {meta.recipient_name}
                  </div>
                  <div className="text-sm">
                    <span className="text-muted-foreground block text-xs uppercase">Telepon</span>
                    {meta.recipient_phone ?? "-"}
                  </div>
                  <div className="text-sm col-span-2">
                    <span className="text-muted-foreground block text-xs uppercase">Alamat</span>
                    {meta.address_line}{meta.city ? `, ${meta.city}` : ""}{meta.province ? `, ${meta.province}` : ""}{meta.postal_code ? ` ${meta.postal_code}` : ""}
                  </div>
                  {meta.notes && (
                    <div className="text-sm col-span-2">
                      <span className="text-muted-foreground block text-xs uppercase">Catatan</span>
                      {meta.notes}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            <OrderActions
              orderId={orderId}
              order={order}
              address={address as string}
              actor={actorOf(order)}
              evidence={evidence}
              onTxAttached={attachTx}
            />

            <EvidenceList orderId={orderId} evidence={evidence} onUpload={handleUpload} onTxAttached={attachTx} />
            </>
          )}
        </main>
      )}
    </div>
  );
}
