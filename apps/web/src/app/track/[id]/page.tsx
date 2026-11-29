import Link from "next/link";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchOrder, isContractConfigured } from "@/lib/chain";
import { getPool } from "@/lib/db";
import type { OnChainOrder } from "@/lib/abi";
import { Timeline } from "@/components/orders/timeline";
import { getStatusLabel, OrderStatus } from "@/lib/abi";

// Tracking publik: HANYA status enum kontrak (Paid, Accepted, Packed, InTransit,
// Delivered, Completed, Cancelled) + item_name. Tanpa data penerima, alamat,
// telepon, notes, event, timestamp, atau URL bukti.

/** Ambil item_name saja dari metadata off-chain (kolom tunggal, tanpa PII). */
async function fetchItemName(orderId: number): Promise<string | null> {
  try {
    const pool = getPool();
    const [rows] = await pool.query(
      "select item_name from order_metadata where order_id = ?",
      [orderId]
    );
    const row = (rows as Array<{ item_name: string }>)[0];
    return row?.item_name ?? null;
  } catch {
    return null;
  }
}

// halaman tracking membaca kontrak + header host setiap request — render blocking

export default async function TrackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const orderId = Number(id);

  let order: OnChainOrder | null = null;
  let itemName: string | null = null;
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
    itemName = await fetchItemName(orderId);
  } catch (e) {
    error = e instanceof Error ? e.message : "Gagal membaca data on-chain.";
  }

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">Tracking publik</p>
          <h1 className="text-[28px] font-semibold tracking-tight">Order #{id}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Halaman ini hanya menampilkan status order dari smart contract. Tidak ada data pribadi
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
            <Card className="shadow-sm">
              <CardHeader className="gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-[16px] font-semibold">Status saat ini</CardTitle>
                  <Badge variant="secondary" className="px-2 py-0.5">
                    {getStatusLabel(order.status)}
                  </Badge>
                </div>
                <CardDescription className="text-sm">
                  {itemName ? `Barang: ${itemName}` : "Nama barang tidak tersedia."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Timeline
                  currentStatus={Number(order.status)}
                  cancelled={Number(order.status) === OrderStatus.Cancelled}
                />
              </CardContent>
            </Card>

            <div className="flex flex-wrap gap-2">
              <Link href={`/track/${orderId}`}>
                <Button variant="outline">Muat ulang</Button>
              </Link>
              <Link href="/dashboard/orders">
                <Button variant="ghost">Buka dashboard</Button>
              </Link>
              <Badge variant="outline" className="self-center">chain 31337</Badge>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
