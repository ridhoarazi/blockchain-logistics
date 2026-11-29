"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { parseEther } from "ethers";
import { useWallet } from "@/lib/wallet";
import { insertMetadata } from "@/lib/orders/data";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AlertTriangle, ShoppingCart, Wallet, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "cn";

type FormData = {
  seller_address: string;
  warehouse_address: string;
  courier_address: string;
  item_name: string;
  item_description: string;
  item_category: string;
  amount: string;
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

type DirectoryUser = { email: string; wallet_address: string };

type AddressFieldProps = {
  label: string;
  id: string;
  role: "seller" | "warehouse" | "courier";
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
};

function AddressField({
  label,
  id,
  role,
  value,
  onChange,
  error,
  disabled,
}: AddressFieldProps) {
  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [manual, setManual] = useState(false);

  useEffect(() => {
    if (disabled) return;
    async function fetchUsers() {
      try {
        const res = await fetch(`/api/users/directory?role=${role}`, {
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          setUsers(data);
        } else if (res.status === 401) {
          setUsers([]);
        } else {
          setUsers([]);
        }
      } catch {
        setUsers([]);
      } finally {
        setLoading(false);
      }
    }
    fetchUsers();
  }, [role, disabled]);

  function short(addr: string) {
    return `${addr.slice(0, 6)}\u2026${addr.slice(-4)}`;
  }

  if (manual) {
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor={id} className="text-sm font-medium">
            {label}
          </Label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setManual(false)}
            disabled={disabled}
            className="text-xs h-6 px-2 gap-1"
          >
            <ChevronUp className="h-3 w-3" />
            Pilih dari daftar
          </Button>
        </div>
        <Input
                  id={id}
                  value={value}
                  onChange={(e) => {
                    onChange(e.target.value);
                  }}
                  placeholder="0x..."
          disabled={disabled}
          className={cn("mt-1", error && "border-destructive focus-visible:ring-destructive")}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        {error && <p id={`${id}-error`} className="text-xs text-destructive" role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label htmlFor={id} className="text-sm font-medium">
          {label}
        </Label>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setManual(true)}
          disabled={disabled}
          className="text-xs h-6 px-2 gap-1"
        >
          <ChevronDown className="h-3 w-3" />
          Isi alamat manual
        </Button>
      </div>
      {loading ? (
        <Select disabled>
          <SelectTrigger id={id} className="w-full">
            <SelectValue placeholder="Memuat daftar..." />
          </SelectTrigger>
        </Select>
      ) : users.length === 0 ? (
        <>
          <Select disabled>
            <SelectTrigger id={id} className="w-full">
              <SelectValue placeholder="Tidak ada opsi" />
            </SelectTrigger>
          </Select>
          <p className="text-xs text-muted-foreground">
            Belum ada {role === "seller" ? "seller" : role === "warehouse" ? "gudang" : "kurir"} dengan wallet tertaut dan role aktif.
            Minta admin memberi role atau minta pengguna menautkan wallet.
          </p>
        </>
      ) : (
              <Select value={value} onValueChange={(v: string | null) => { if (v !== null) onChange(v); }} disabled={disabled}>
          <SelectTrigger id={id} className="w-full" aria-invalid={!!error}>
            <SelectValue placeholder={`Pilih ${role}`} />
          </SelectTrigger>
          <SelectContent>
            {users.map((u) => (
              <SelectItem key={u.wallet_address} value={u.wallet_address}>
                {u.email} \u2014 {short(u.wallet_address)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {error && <p id={`${id}-error`} className="text-xs text-destructive" role="alert">{error}</p>}
    </div>
  );
}

type FieldProps = {
  label: string;
  id: string;
  type?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  className?: string;
  step?: string;
};

function Field({
  label,
  id,
  type = "text",
  value,
  onChange,
  placeholder,
  error,
  disabled,
  className,
  step,
}: FieldProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-sm font-medium">{label}</Label>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        disabled={disabled}
        step={step}
        className={cn("mt-1", error && "border-destructive focus-visible:ring-destructive", className)}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && <p id={`${id}-error`} className="text-xs text-destructive" role="alert">{error}</p>}
    </div>
  );
}

export default function NewOrderPage() {
  const { contract, signer, address, isConnected, hasWallet } = useWallet();
  const { user, loading: authLoading } = useAuth();
  const [form, setForm] = useState<FormData>(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ orderId: number; itemName: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const isBuyer = user?.role === "buyer" || user?.role === "admin";

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">Memuat...</div>
      </div>
    );
  }

  function setField<K extends keyof FormData>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: "" }));
    }
  }

  function validateForm(): boolean {
    const newErrors: Record<string, string> = {};

    if (!/^0x[0-9a-fA-F]{40}$/.test(form.seller_address.trim())) {
      newErrors.seller_address = "Alamat tidak valid (format 0x + 40 hex).";
    }
    if (!/^0x[0-9a-fA-F]{40}$/.test(form.warehouse_address.trim())) {
      newErrors.warehouse_address = "Alamat tidak valid (format 0x + 40 hex).";
    }
    if (!/^0x[0-9a-fA-F]{40}$/.test(form.courier_address.trim())) {
      newErrors.courier_address = "Alamat tidak valid (format 0x + 40 hex).";
    }
    if (!form.item_name.trim()) {
      newErrors.item_name = "Nama barang wajib diisi.";
    }
    const amountWei = parseEther(form.amount || "0");
    if (amountWei <= BigInt(0)) {
      newErrors.amount = "Jumlah ETH harus lebih dari 0.";
    }
    if (!form.recipient_name.trim()) {
      newErrors.recipient_name = "Nama penerima wajib diisi.";
    }
    if (!form.address_line.trim()) {
      newErrors.address_line = "Alamat lengkap wajib diisi.";
    }

    setFieldErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (!contract || !signer || !address) {
      setError("Wallet belum terhubung.");
      return;
    }
    if (!isConnected) {
      setError("Wallet belum terhubung. Hubungkan MetaMask terlebih dahulu.");
      return;
    }
    if (!validateForm()) return;

    setSubmitting(true);
    try {
      const tx = await contract.buy(
        form.seller_address.trim(),
        form.warehouse_address.trim(),
        form.courier_address.trim(),
        { value: parseEther(form.amount) }
      );
      const receipt = await tx.wait();
      if (!receipt) throw new Error("Transaksi tidak mendapatkan receipt.");

      const count: bigint = await contract.orderCount();
      const orderId = Number(count);
      const amountWeiStr = parseEther(form.amount).toString();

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
      setFieldErrors({});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membuat order.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-center gap-2">
          <ShoppingCart className="h-6 w-6" />
          <h1 className="text-[28px] font-semibold tracking-tight">Buat Order Baru</h1>
        </div>
        <p className="text-muted-foreground text-sm">
          Diisi oleh Buyer. Order dan escrow dibuat on-chain lewat MetaMask; metadata
          (barang, alamat pengiriman) disimpan di MySQL lokal.
        </p>

        {!hasWallet && (
          <Alert variant="destructive" className="mb-4">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Wallet tidak terdeteksi</AlertTitle>
            <AlertDescription>Install MetaMask lalu muat ulang halaman.</AlertDescription>
          </Alert>
        )}
        {!isConnected && hasWallet && (
          <Alert className="border-primary/20 bg-primary/5 mb-4">
            <Wallet className="h-4 w-4" />
            <AlertTitle>Hubungkan Wallet</AlertTitle>
            <AlertDescription>Konektifkan MetaMask sebelum membuat order.</AlertDescription>
          </Alert>
        )}
        {!isBuyer && (
          <Alert variant="destructive" className="mb-4">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Akses ditolak</AlertTitle>
            <AlertDescription>Hanya user dengan role Buyer atau Admin yang dapat membuat order.</AlertDescription>
          </Alert>
        )}

        {error && (
          <Alert variant="destructive" className="mb-4">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Gagal</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {success && (
          <Alert className="mb-4">
            <ShoppingCart className="h-4 w-4" />
            <AlertTitle>Order dibuat</AlertTitle>
            <AlertDescription>
                          Order #{success.orderId} (&ldquo;{success.itemName}&rdquo;) telah dibuat dan metadata
                          disimpan di MySQL.{" "}
              <Link href={`/dashboard/orders/${success.orderId}`} className="underline hover:no-underline">
                Lihat detail
              </Link>
              .
            </AlertDescription>
          </Alert>
        )}

        {isBuyer && (
          <>
            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle className="text-[16px] font-semibold">Barang</CardTitle>
                <CardDescription className="text-sm">Informasi barang yang dikirim</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
                  <div className="col-span-2">
                    <AddressField
                      label="Alamat Penjual (Seller)"
                      id="seller_address"
                      role="seller"
                      value={form.seller_address}
                      onChange={(v) => setField("seller_address", v)}
                      error={fieldErrors.seller_address}
                      disabled={!isConnected}
                    />
                  </div>
                  <div className="col-span-2">
                    <AddressField
                      label="Alamat Gudang (Warehouse)"
                      id="warehouse_address"
                      role="warehouse"
                      value={form.warehouse_address}
                      onChange={(v) => setField("warehouse_address", v)}
                      error={fieldErrors.warehouse_address}
                      disabled={!isConnected}
                    />
                  </div>
                  <div className="col-span-2">
                    <AddressField
                      label="Alamat Kurir (Courier)"
                      id="courier_address"
                      role="courier"
                      value={form.courier_address}
                      onChange={(v) => setField("courier_address", v)}
                      error={fieldErrors.courier_address}
                      disabled={!isConnected}
                    />
                  </div>
                  <div>
                    <Field
                      label="Nama Barang"
                      id="item_name"
                      value={form.item_name}
                      onChange={(e) => setField("item_name", e.target.value)}
                      placeholder="Contoh: Laptop"
                      error={fieldErrors.item_name}
                      disabled={!isConnected}
                    />
                  </div>
                  <div>
                    <Field
                      label="Kategori"
                      id="item_category"
                      value={form.item_category}
                      onChange={(e) => setField("item_category", e.target.value)}
                      placeholder="Elektronik"
                      disabled={!isConnected}
                    />
                  </div>
                  <div className="col-span-2">
                    <Field
                      label="Deskripsi"
                      id="item_description"
                      value={form.item_description}
                      onChange={(e) => setField("item_description", e.target.value)}
                      placeholder="Deskripsi singkat barang"
                      disabled={!isConnected}
                    />
                  </div>
                  <div>
                    <Field
                      label="Jumlah ETH (escrow)"
                      id="amount"
                      type="number"
                      step="0.0001"
                      value={form.amount}
                      onChange={(e) => setField("amount", e.target.value)}
                      placeholder="0.01"
                      error={fieldErrors.amount}
                      disabled={!isConnected}
                    />
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card className="shadow-sm">
              <CardHeader>
                <CardTitle className="text-[16px] font-semibold">Penerima</CardTitle>
                <CardDescription className="text-sm">Alamat pengiriman dan kontak penerima</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
                  <div className="col-span-2">
                    <Field
                      label="Nama Penerima"
                      id="recipient_name"
                      value={form.recipient_name}
                      onChange={(e) => setField("recipient_name", e.target.value)}
                      error={fieldErrors.recipient_name}
                      disabled={!isConnected}
                    />
                  </div>
                  <div>
                    <Field
                      label="Telepon Penerima"
                      id="recipient_phone"
                      value={form.recipient_phone}
                      onChange={(e) => setField("recipient_phone", e.target.value)}
                      placeholder="08xx-xxxx-xxxx"
                      disabled={!isConnected}
                    />
                  </div>
                  <div className="col-span-2">
                    <Field
                      label="Alamat Lengkap"
                      id="address_line"
                      value={form.address_line}
                      onChange={(e) => setField("address_line", e.target.value)}
                      error={fieldErrors.address_line}
                      disabled={!isConnected}
                    />
                  </div>
                  <div>
                    <Field
                      label="Kota"
                      id="city"
                      value={form.city}
                      onChange={(e) => setField("city", e.target.value)}
                      disabled={!isConnected}
                    />
                  </div>
                  <div>
                    <Field
                      label="Provinsi"
                      id="province"
                      value={form.province}
                      onChange={(e) => setField("province", e.target.value)}
                      disabled={!isConnected}
                    />
                  </div>
                  <div>
                    <Field
                      label="Kode Pos"
                      id="postal_code"
                      value={form.postal_code}
                      onChange={(e) => setField("postal_code", e.target.value)}
                      disabled={!isConnected}
                    />
                  </div>
                  <div className="col-span-2">
                    <Field
                      label="Catatan"
                      id="notes"
                      value={form.notes}
                      onChange={(e) => setField("notes", e.target.value)}
                      placeholder="Catatan tambahan untuk kurir"
                      disabled={!isConnected}
                    />
                  </div>
                  <div className="col-span-2 flex items-end gap-2 pt-2">
                    <Button type="submit" disabled={!isConnected || submitting} className="w-full gap-2">
                      {submitting ? "Membuat..." : "Buat Order (Buy + Escrow)"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}