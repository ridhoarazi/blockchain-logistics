import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Package, Truck, UserCheck, Factory, ShoppingCart, LogIn, ArrowRight } from "lucide-react";
import { getStatusLabel, getStatusColor, OrderStatus } from "@/lib/abi";

export default function Home() {
  return (
    <div className="min-h-screen bg-background">
      <section className="py-16 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-[28px] font-semibold tracking-tight">
              Tracking logistik transparan dengan escrow on-chain
            </h1>
            <p className="mt-4 text-muted-foreground text-sm leading-relaxed">
              Sistem pelacakan paket dari seller ke receiver: setiap perubahan status divalidasi smart contract,
              escrow ETH dicairkan otomatis saat konfirmasi. Untuk demo UAS.
            </p>
            <div className="mt-8 flex items-center justify-center gap-4">
              <Link href="/login">
                <Button size="lg" className="gap-2">
                  <LogIn className="h-4 w-4" />
                  Masuk
                </Button>
              </Link>
              <Link href="/dashboard">
                <Button size="lg" variant="outline" className="gap-2">
                  Lihat demo
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-[16px] font-semibold">Peran dalam sistem</h2>
            <p className="mt-2 text-muted-foreground text-sm">Setiap peran punya aksi yang berbeda di timeline pengiriman</p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto">
            {[
              { label: "Pembeli", icon: ShoppingCart, desc: "Membuat order & bayar escrow. Konfirmasi penerimaan untuk cairkan dana." },
              { label: "Penjual", icon: Package, desc: "Menerima pesanan. Menerima dana escrow setelah pembeli konfirmasi." },
              { label: "Gudang", icon: Factory, desc: "Verifikasi & kemas barang. Upload bukti & hash evidence untuk pack." },
              { label: "Kurir", icon: Truck, desc: "Ambil & antar barang. Upload bukti & hash evidence untuk ship & deliver." },
            ].map((t) => (
              <Card key={t.label} className="py-6 text-center">
                <CardHeader>
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary mx-auto">
                    <t.icon className="h-6 w-6" />
                  </div>
                  <CardTitle className="text-base">{t.label}</CardTitle>
                  <CardDescription className="text-xs leading-snug">{t.desc}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-[16px] font-semibold">Alur transaksi (smart contract)</h2>
            <p className="mt-2 text-muted-foreground text-sm">Setiap tahap divalidasi on-chain. Role tidak boleh melompat status.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 max-w-6xl mx-auto">
            <StatusStep number={1} icon={<ShoppingCart className="h-6 w-6" />} title="1. Buyer Buy" desc="Pembeli membuat order & bayar escrow" status={OrderStatus.Paid} role="Pembeli" />
            <StatusStep number={2} icon={<Package className="h-6 w-6" />} title="2. Seller Accept" desc="Penjual terima pesanan" status={OrderStatus.Accepted} role="Penjual" />
            <StatusStep number={3} icon={<Factory className="h-6 w-6" />} title="3. Warehouse Pack" desc="Gudang verifikasi & packing + evidence hash" status={OrderStatus.Packed} role="Gudang" />
            <StatusStep number={4} icon={<Truck className="h-6 w-6" />} title="4. Courier Ship → Deliver" desc="Kurir pickup & antar + evidence hash" status={OrderStatus.InTransit} role="Kurir" />
            <StatusStep number={5} icon={<UserCheck className="h-6 w-6" />} title="5. Buyer Confirm" desc="Pembeli konfirmasi → escrow cair ke penjual" status={OrderStatus.Completed} role="Pembeli" />
          </div>
        </div>
      </section>

      <section className="py-16 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-[16px] font-semibold">Teknologi</h2>
            <p className="mt-2 text-muted-foreground text-sm">Stack modern, type-safe, dan 100% lokal untuk demo UAS</p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto">
            {[
              { label: "Next.js 16", desc: "App Router, RSC, TS" },
              { label: "Tailwind v4", desc: "CSS-first, design tokens" },
              { label: "shadcn/ui", desc: "Accessible components" },
              { label: "MySQL (Laragon)", desc: "Database lokal" },
              { label: "Hardhat", desc: "Solidity dev & test lokal" },
              { label: "ethers.js 6", desc: "EVM interaction" },
              { label: "bcrypt + JWT", desc: "Auth lokal, cookie HttpOnly" },
              { label: "MetaMask", desc: "Wallet connect" },
            ].map((t) => (
              <Card key={t.label} className="text-center py-6">
                <CardHeader>
                  <CardTitle className="text-base">{t.label}</CardTitle>
                  <CardDescription className="text-xs">{t.desc}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t py-8 text-center text-sm text-muted-foreground">
        UAS Blockchain Logistics — Educational Demo Only. Not for real funds.
      </footer>
    </div>
  );
}

function StatusStep({ number, icon, title, desc, status, role }: { number: number; icon: React.ReactNode; title: string; desc: string; status: number; role: string }) {
  return (
    <Card className="relative flex flex-col items-center text-center py-6 px-1">
      <div className="absolute top-2 left-2 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">{number}</div>
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">{icon}</div>
      <CardHeader className="w-full items-center justify-items-center text-center px-3">
        <CardTitle className="text-sm text-center w-full">{title}</CardTitle>
        <CardDescription className="text-center w-full text-xs leading-snug">{desc}</CardDescription>
      </CardHeader>
      <div className="flex items-center justify-center gap-2 mt-2 px-2">
        <Badge variant="secondary" className={getStatusColor(status)}>{getStatusLabel(status)}</Badge>
        <Badge variant="outline" className="text-xs">{role}</Badge>
      </div>
    </Card>
  );
}
