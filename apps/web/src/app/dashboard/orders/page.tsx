"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useWallet } from "@/lib/wallet";
import { fetchAllOrders, fetchRoles } from "@/lib/chain";
import { fetchMetadata } from "@/lib/orders/data";
import type { OrderMetadataRow } from "@/lib/orders/types";
import { useAuth } from "@/lib/auth-context";
import { useDemoRole } from "@/lib/demo-role";
import { RoleFlags } from "@/lib/chain";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertCircle, Package, Wallet } from "lucide-react";
import { getStatusColor, getStatusLabel } from "@/lib/abi";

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
  const { contract, address, isConnected, hasWallet } = useWallet();
  const { user, loading: authLoading } = useAuth();
  const { role: demoRole } = useDemoRole();
  const [orders, setOrders] = useState<OnChainOrder[]>([]);
  const [meta, setMeta] = useState<Map<number, OrderMetadataRow>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [walletRoles, setWalletRoles] = useState<RoleFlags | undefined>();

  const effectiveRole = user?.role || demoRole;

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
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Wallet tidak terdeteksi</AlertTitle>
          <AlertDescription>
            Install MetaMask lalu muat ulang halaman.
          </AlertDescription>
        </Alert>
      )}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Daftar Order</h1>
            <p className="mt-1 text-muted-foreground">
              Semua order on-chain. Detail + aksi tersedia di halaman detail order.
            </p>
          </div>
          {(effectiveRole === "buyer" || effectiveRole === "admin") && (
            <Link href="/dashboard/orders/new">
              <Button disabled={!isConnected}>
                <Package className="h-4 w-4" /> Buat Order Baru
              </Button>
            </Link>
          )}
        </div>

        {!isConnected && hasWallet && (
          <Alert>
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

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order #</TableHead>
              <TableHead className="text-left">Pembeli</TableHead>
              <TableHead className="text-left">Penjual</TableHead>
              <TableHead className="text-left">Gudang</TableHead>
              <TableHead className="text-left">Kurir</TableHead>
              <TableHead className="text-left">Status</TableHead>
              <TableHead className="text-left">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7}>Memuat data dari blockchain…</TableCell>
              </TableRow>
            ) : filteredOrders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7}>
                  {orders.length === 0
                    ? "Belum ada order."
                    : `Tidak ada order untuk role ${effectiveRole}.`}
                </TableCell>
              </TableRow>
            ) : (
              filteredOrders.map((order) => {
                const id = Number(order.id ?? 0);
                const m = meta.get(id);
                const status = Number(order.status);
                const roleBadge =
                  walletRoles?.isSeller && effectiveRole === "seller"
                    ? "Anda"
                    : walletRoles?.isWarehouse && effectiveRole === "warehouse"
                      ? "Anda"
                      : walletRoles?.isCourier && effectiveRole === "courier"
                        ? "Anda"
                        : "-";
                return (
                  <TableRow key={id}>
                    <TableCell className="font-mono font-medium">#{id}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{short(order.buyer)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{short(order.seller)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{short(order.warehouse)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{short(order.courier)}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className={getStatusColor(status)}>
                        {getStatusLabel(status)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Link href={`/dashboard/orders/${id}`}>
                        <Button size="sm" className="w-full">
                          Detail {m ? `· ${m.item_name}` : ""}
                        </Button>
                      </Link>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        <div className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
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

function short(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}
