"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useWallet } from "@/lib/wallet";
import { fetchAllOrders, fetchRoles } from "@/lib/chain";
import { fetchMetadata } from "@/lib/orders/data";
import type { OrderMetadataRow } from "@/lib/orders/types";
import { useAuth } from "@/lib/auth-context";
import { RoleFlags } from "@/lib/chain";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertCircle, Package, Wallet, Plus } from "lucide-react";
import { getStatusColor, getStatusLabel } from "@/lib/abi";
import { formatEther } from "ethers";
import { cn } from "cn";
import { useRouter } from "next/navigation";

type OnChainOrder = {
  id?: number;
  buyer: string;
  seller: string;
  warehouse: string;
  courier: string;
  amount: bigint;
  status: number;
  evidenceHash: string;
};

export default function OrdersPage() {
  const router = useRouter();
  const { contract, address, isConnected, hasWallet } = useWallet();
  const { user, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState<OnChainOrder[]>([]);
  const [meta, setMeta] = useState<Map<number, OrderMetadataRow>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [walletRoles, setWalletRoles] = useState<RoleFlags | undefined>();

  const effectiveRole = user?.role || "buyer";

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!contract || !address || !hasWallet) {
        setLoading(false);
        return;
      }
      try {
        const [orderList, roles] = await Promise.all([
          fetchAllOrders(),
          fetchRoles(address),
        ]);
        if (cancelled) return;
        setWalletRoles(roles);
        const rows: OnChainOrder[] = orderList;
        setOrders(rows);

        const ids = rows.map((r) => Number(r.id ?? 0)).filter((id) => id > 0);
        if (ids.length) {
          const map = await fetchMetadata(ids);
          if (!cancelled) setMeta(map);
        }
        if (!cancelled) setError(null);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Gagal memuat order");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [contract, address, hasWallet]);

  function filterOrdersByRole(orders: OnChainOrder[], role: string): OnChainOrder[] {
    function canAct(order: OnChainOrder, actor: "seller" | "warehouse" | "courier" | "buyer") {
      const mine = (addr: string) => addr.toLowerCase() === (address ?? "").toLowerCase();
      switch (actor) {
        case "seller": return mine(order.seller);
        case "warehouse": return mine(order.warehouse);
        case "courier": return mine(order.courier);
        case "buyer": return mine(order.buyer);
      }
    }
    if (role === "admin") return orders;
    if (role === "buyer") return orders.filter((o) => canAct(o, "buyer"));
    if (role === "seller") return orders.filter((o) => canAct(o, "seller"));
    if (role === "warehouse") return orders.filter((o) => canAct(o, "warehouse"));
    if (role === "courier") return orders.filter((o) => canAct(o, "courier"));
    return [];
  }

  function short(addr: string) {
    return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">Memuat...</div>
      </div>
    );
  }

  const filteredOrders = filterOrdersByRole(orders, effectiveRole);

  return (
    <div className="min-h-screen bg-background">
      {!hasWallet && (
        <Alert variant="destructive" className="m-4">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Wallet tidak terdeteksi</AlertTitle>
          <AlertDescription>Install MetaMask lalu muat ulang halaman.</AlertDescription>
        </Alert>
      )}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h1 className="text-[28px] font-semibold tracking-tight">Daftar Order</h1>
            <p className="mt-1 text-muted-foreground text-sm">Semua order on-chain. Klik baris untuk detail dan aksi.</p>
          </div>
          {(effectiveRole === "buyer" || effectiveRole === "admin") && (
            <Link href="/dashboard/orders/new">
              <Button disabled={!isConnected} className="gap-2">
                <Plus className="h-4 w-4" /> Buat pesanan
              </Button>
            </Link>
          )}
        </div>

        {!isConnected && hasWallet && (
          <Alert className="border-primary/20 bg-primary/5">
            <Wallet className="h-4 w-4" />
            <AlertTitle>Hubungkan Wallet</AlertTitle>
            <AlertDescription>Konektifkan MetaMask untuk melihat role dan aksi Anda.</AlertDescription>
          </Alert>
        )}

        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="rounded-lg border bg-card overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead className="w-[80px]">ID</TableHead>
                <TableHead>Barang</TableHead>
                <TableHead className="w-[160px]">Status</TableHead>
                <TableHead className="w-[120px] text-right">Jumlah</TableHead>
                <TableHead className="w-[280px]">Pihak</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Memuat data dari blockchain…</TableCell>
                </TableRow>
              ) : filteredOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8">
                    {orders.length === 0 ? (
                      <div className="flex flex-col items-center gap-3 text-muted-foreground">
                        <Package className="h-10 w-10 text-muted-foreground/50" />
                        <p className="text-sm">Belum ada order.</p>
                        {(effectiveRole === "buyer" || effectiveRole === "admin") && (
                          <Link href="/dashboard/orders/new">
                            <Button size="sm" className="gap-2" disabled={!isConnected}>
                              <Plus className="h-3.5 w-3.5" /> Buat pesanan
                            </Button>
                          </Link>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm">Tidak ada order untuk role <span className="font-medium capitalize">{effectiveRole}</span>.</p>
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                filteredOrders.map((order) => {
                  const id = Number(order.id ?? 0);
                  const m = meta.get(id);
                  const status = Number(order.status);
                  return (
                    <TableRow
                      key={id}
                      className="cursor-pointer hover:bg-muted/50 transition-colors"
                      onClick={() => router.push(`/dashboard/orders/${id}`)}
                    >
                      <TableCell className="font-mono font-medium">#{id}</TableCell>
                      <TableCell className="font-medium">{m?.item_name ?? "—"}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className={cn(getStatusColor(status), "px-2 py-0.5")}>
                          {getStatusLabel(status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm">
                        {formatEther(order.amount)} ETH
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground flex items-center gap-2">
                        <span className="flex items-center gap-1">
                          <span className="w-10 text-xs">Pembeli</span>
                          <span className="font-mono">{short(order.buyer)}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-10 text-xs">Penjual</span>
                          <span className="font-mono">{short(order.seller)}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-12 text-xs">Gudang</span>
                          <span className="font-mono">{short(order.warehouse)}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-10 text-xs">Kurir</span>
                          <span className="font-mono">{short(order.courier)}</span>
                        </span>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>Role aktif:</span>
          <Badge variant="secondary" className="capitalize">{effectiveRole}</Badge>
          {user && <Badge variant="outline">Terautentikasi</Badge>}
        </div>

        {orders.length > 0 && effectiveRole === "buyer" && !walletRoles?.isSeller && (
          <p className="text-sm text-muted-foreground">
            Catatan: role Anda saat ini <b>Buyer</b>. Aksi penjual/gudang/kurir tersedia hanya jika alamat
            wallet Anda diatur sebagai aktor tersebut di smart contract (Admin → Atur Role).
          </p>
        )}
      </main>
    </div>
  );
}
