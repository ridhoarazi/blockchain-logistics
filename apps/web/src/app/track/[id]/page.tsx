import Link from "next/link";
import { headers } from "next/headers";
import { formatEther } from "ethers";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { OrderTimeline, StatusBadge } from "@/components/orders/order-status";
import { QrShare } from "@/components/orders/qr";
import {
  fetchOrder,
  fetchOrderEvents,
  isContractConfigured,
  shortAddress,
  type OrderEvent,
} from "@/lib/chain";
import type { OnChainOrder } from "@/lib/abi";

// halaman tracking membaca kontrak + header host setiap request — render blocking

export default async function TrackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const orderId = Number(id);

  let order: OnChainOrder | null = null;
  let events: OrderEvent[] = [];
  let error: string | null = null;

  try {
    if (!Number.isInteger(orderId) || orderId <= 0) throw new Error("ID order tidak valid.");
    if (!isContractConfigured) {
      throw new Error(
        "Kontrak belum dikonfigurasi pada aplikasi ini (NEXT_PUBLIC_CONTRACT_ADDRESS kosong)."
      );
    }
    order = await fetchOrder(orderId);
    if (!order) throw new Error(`Order #${orderId} tidak ditemukan di kontrak.`);
    events = await fetchOrderEvents(orderId);
  } catch (e) {
    error = e instanceof Error ? e.message : "Gagal membaca data on-chain.";
  }

  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  const trackUrl = `${proto}://${host}/track/${orderId}`;

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div>
          <p className="text-sm text-muted-foreground">Tracking publik</p>
          <h1 className="text-3xl font-bold tracking-tight">Order #{id}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Halaman ini membaca status langsung dari smart contract. Tidak menampilkan data pribadi
            pengiriman.
          </p>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Tidak dapat menampilkan tracking</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {order && (
          <>
            <Card>
              <CardHeader className="gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-lg">Status saat ini</CardTitle>
                  <StatusBadge status={order.status} />
                  <span className="ml-auto font-mono text-sm">{formatEther(order.amount)} ETH escrow</span>
                </div>
                <CardDescription>
                  Buyer {shortAddress(order.buyer)} · Seller {shortAddress(order.seller)} · Warehouse{" "}
                  {shortAddress(order.warehouse)} · Courier {shortAddress(order.courier)}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <OrderTimeline order={order} events={events} />
              </CardContent>
            </Card>

            <div className="grid gap-4 sm:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Bukti terakhir</CardTitle>
                  <CardDescription>Hash pada kontrak (bukan bukti isi file).</CardDescription>
                </CardHeader>
                <CardContent className="space-y-1 text-xs">
                  <p className="break-all font-mono">{order.evidenceHash}</p>
                  <p className="text-muted-foreground">
                    {events.length} event OrderUpdated tercatat untuk order ini.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">QR tracking</CardTitle>
                  <CardDescription>Bagikan tautan ini untuk melacak paket.</CardDescription>
                </CardHeader>
                <CardContent>
                  <QrShare url={trackUrl} />
                </CardContent>
              </Card>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link href={`/track/${orderId}`}>
                <Button variant="outline">Muat ulang</Button>
              </Link>
              <Link href="/dashboard/orders">
                <Button variant="ghost">Buka dashboard</Button>
              </Link>
              <Badge variant="outline" className="self-center">
                chain 31337
              </Badge>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
