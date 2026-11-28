"use client";

import Link from "next/link";
import { useState } from "react";
import { parseEther, formatEther } from "ethers";
import { useWallet } from "@/lib/wallet";
import { insertMetadata } from "@/lib/orders/data";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertTriangle, ShoppingCart, Wallet } from "lucide-react";

type FormData = {
  seller_address: string;
  warehouse_address: string;
  courier_address: string;
  item_name: string;
  item_description: string;
  item_category: string;
  amount: string; // ETH sebagai string
  recipient_name: string;
  recipient_phone: string;
  address_line: string;
  city: string;
  province: string;
  postal_code: string;
  notes: string;
};

const EMPTY: FormData = {
  seller_address: "",
  warehouse_address: "",
  courier_address: "",
  item_name: "",
  item_description: "",
  item_category: "",
  amount: "",
  recipient_name: "",
  recipient_phone: "",
  address_line: "",
  city: "",
  province: "",
  postal_code: "",
  notes: "",
};

export default function NewOrderPage() {
  const { contract, signer, address, isConnected, hasWallet, connect } = useWallet();
  const { user, loading: authLoading } = useAuth();
  const [form, setForm] = useState<FormData>(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ orderId: number; itemName: string } | null>(null);

  const isBuyer = user?.role === "buyer" || user?.role === "admin";

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">Memuat...</div>
      </div>
    );
  }

  function set<K extends keyof FormData>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (!contract || !signer || !address) {
      setError("Wallet belum terhubung.");
      return;
    }
    for (const f of ["seller_address", "warehouse_address", "courier_address"] as const) {
      if (!/^0x[0-9a-fA-F]{40}$/.test(form[f].trim())) {
        setError(`Alamat ${f} tidak valid (butuh 0x + 40 hex).`);
        return;
      }
    }
    const amountWei = parseEther(form.amount || "0");
    if (amountWei <= BigInt(0)) {
      setError("Jumlah ETH harus lebih dari 0.");
      return;
    }

    setSubmitting(true);
    try {
      const tx = await contract.buy(
        form.seller_address.trim(),
        form.warehouse_address.trim(),
        form.courier_address.trim(),
        { value: amountWei }
      );
      const receipt = await tx.wait();
      if (!receipt) throw new Error("Transaksi tidak mendapatkan receipt.");

      const count: bigint = await contract.orderCount();
      const orderId = Number(count);
      const amountWeiStr = amountWei.toString();

      await insertMetadata({
        order_id: orderId,
        buyer_address: address,
        seller_address: form.seller_address.trim(),
        warehouse_address: form.warehouse_address.trim(),
        courier_address: form.courier_address.trim(),
        item_name: form.item_name.trim(),
        item_description: form.item_description.trim() || null,
        item_category: form.item_category.trim() || null,
        amount_wei: amountWeiStr,
        recipient_name: form.recipient_name.trim() || "Penerima",
        recipient_phone: form.recipient_phone.trim() || null,
        address_line: form.address_line.trim() || "-",
        city: form.city.trim() || null,
        province: form.province.trim() || null,
        postal_code: form.postal_code.trim() || null,
        notes: form.notes.trim() || null,
      });

      setSuccess({ orderId, itemName: form.item_name.trim() });
      setForm(EMPTY);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membuat order.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-center gap-2">
          <ShoppingCart className="h-6 w-6" />
          <h1 className="text-3xl font-bold tracking-tight">Buat Order Baru</h1>
        </div>
        <p className="text-muted-foreground">
          Diisi oleh Buyer. Order dan escrow dibuat on-chain lewat MetaMask; metadata
          (barang, alamat pengiriman) disimpan di MySQL lokal.
        </p>

        {!hasWallet && (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Wallet tidak terdeteksi</AlertTitle>
                    <AlertDescription>
                      Install MetaMask lalu muat ulang halaman.
                    </AlertDescription>
                  </Alert>
                )}
                {!isConnected && hasWallet && (
                  <Alert>
                    <Wallet className="h-4 w-4" />
                    <AlertTitle>Hubungkan Wallet</AlertTitle>
                    <AlertDescription>
                      Konektifkan MetaMask sebelum membuat order.
                    </AlertDescription>
                  </Alert>
                )}
                {!isBuyer && (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Akses ditolak</AlertTitle>
                    <AlertDescription>
                      Hanya user dengan role Buyer atau Admin yang dapat membuat order.
                    </AlertDescription>
                  </Alert>
                )}

                {error && (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Gagal</AlertTitle>
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}

                {success && (
                  <Alert>
                    <ShoppingCart className="h-4 w-4" />
                    <AlertTitle>Order dibuat</AlertTitle>
                    <AlertDescription>
                      Order #{success.orderId} (&ldquo;{success.itemName}&rdquo;) telah dibuat dan metadata
                      disimpan di MySQL. <Link href={`/dashboard/orders/${success.orderId}`}>Lihat detail</Link>.
                    </AlertDescription>
                  </Alert>
                )}

                {isBuyer && (
                  <Card>
          <CardHeader>
            <CardTitle>Form Order</CardTitle>
            <CardDescription>
              Alamat penjual, gudang, dan kurir adalah alamat wallet yang telah diatur
              sebagai aktor melalui Admin → Atur Role.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
              <div className="col-span-2">
                <Label htmlFor="seller_address">Alamat Penjual (Seller)</Label>
                <Input
                  id="seller_address"
                  value={form.seller_address}
                  onChange={(e) => set("seller_address", e.target.value)}
                  placeholder="0x..."
                  disabled={!isConnected}
                />
              </div>
              <div className="col-span-2">
                <Label htmlFor="warehouse_address">Alamat Gudang (Warehouse)</Label>
                <Input
                  id="warehouse_address"
                  value={form.warehouse_address}
                  onChange={(e) => set("warehouse_address", e.target.value)}
                  placeholder="0x..."
                  disabled={!isConnected}
                />
              </div>
              <div className="col-span-2">
                <Label htmlFor="courier_address">Alamat Kurir (Courier)</Label>
                <Input
                  id="courier_address"
                  value={form.courier_address}
                  onChange={(e) => set("courier_address", e.target.value)}
                  placeholder="0x..."
                  disabled={!isConnected}
                />
              </div>
              <div>
                <Label htmlFor="item_name">Nama Barang</Label>
                <Input id="item_name" value={form.item_name} onChange={(e) => set("item_name", e.target.value)} placeholder="Contoh: Laptop" disabled={!isConnected} />
              </div>
              <div>
                <Label htmlFor="item_category">Kategori</Label>
                <Input id="item_category" value={form.item_category} onChange={(e) => set("item_category", e.target.value)} placeholder="Elektronik" disabled={!isConnected} />
              </div>
              <div className="col-span-2">
                <Label htmlFor="item_description">Deskripsi</Label>
                <Input id="item_description" value={form.item_description} onChange={(e) => set("item_description", e.target.value)} disabled={!isConnected} />
              </div>
              <div>
                <Label htmlFor="amount">Jumlah ETH (escrow)</Label>
                <div className="flex items-center gap-2">
                  <Input id="amount" type="number" step="0.0001" value={form.amount} onChange={(e) => set("amount", e.target.value)} placeholder="0.01" disabled={!isConnected} />
                  <span className="text-muted-foreground text-sm">ETH</span>
                </div>
              </div>
              <div className="col-span-2">
                <Label htmlFor="recipient_name">Nama Penerima</Label>
                <Input id="recipient_name" value={form.recipient_name} onChange={(e) => set("recipient_name", e.target.value)} disabled={!isConnected} />
              </div>
              <div>
                <Label htmlFor="recipient_phone">Telepon Penerima</Label>
                <Input id="recipient_phone" value={form.recipient_phone} onChange={(e) => set("recipient_phone", e.target.value)} disabled={!isConnected} />
              </div>
              <div className="col-span-2">
                <Label htmlFor="address_line">Alamat Lengkap</Label>
                <Input id="address_line" value={form.address_line} onChange={(e) => set("address_line", e.target.value)} disabled={!isConnected} />
              </div>
              <div>
                <Label htmlFor="city">Kota</Label>
                <Input id="city" value={form.city} onChange={(e) => set("city", e.target.value)} disabled={!isConnected} />
              </div>
              <div>
                <Label htmlFor="province">Provinsi</Label>
                <Input id="province" value={form.province} onChange={(e) => set("province", e.target.value)} disabled={!isConnected} />
              </div>
              <div>
                <Label htmlFor="postal_code">Kode Pos</Label>
                <Input id="postal_code" value={form.postal_code} onChange={(e) => set("postal_code", e.target.value)} disabled={!isConnected} />
              </div>
              <div className="col-span-2">
                <Label htmlFor="notes">Catatan</Label>
                <Input id="notes" value={form.notes} onChange={(e) => set("notes", e.target.value)} disabled={!isConnected} />
              </div>
              <div className="col-span-2 flex items-end gap-2">
                <Button type="submit" disabled={!isConnected || submitting} className="w-full">
                                  {submitting ? "Membuat…" : "Buat Order (Buy + Escrow)"}
                                </Button>
                              </div>
                            </form>
                          </CardContent>
                        </Card>
                      )}
                      </main>
                    </div>
                  );
                }
