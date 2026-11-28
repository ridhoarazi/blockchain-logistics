import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Wallet, Package, Truck, UserCheck, Factory, ShoppingCart } from "lucide-react";
import { getStatusLabel, getStatusColor, OrderStatus } from "@/lib/abi";

export default function Home() {
  return (
    <div className="min-h-screen bg-background">
      <section className="relative overflow-hidden py-20 lg:py-32">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <Badge className="mb-4 inline-flex items-center gap-1.5 bg-primary/10 text-primary" variant="secondary">
              <Wallet className="h-3 w-3" />
              UAS Blockchain Logistics Tracking System
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
              Tracking Logistik <span className="text-primary">On-Chain</span>
            </h1>
            <p className="mt-6 text-lg leading-8 text-muted-foreground max-w-2xl mx-auto">
              Sistem tracking paket transparan & immutable: Seller → Warehouse → Courier → Receiver.
              Setiap perubahan status tervalidasi smart contract, escrow ETH dicairkan otomatis saat konfirmasi.
            </p>
            <div className="mt-8 flex items-center justify-center gap-4">
              <Link href="/dashboard">
                <Button size="lg" className="gap-2">
                  <Wallet className="h-4 w-4" />
                  Mulai — Hubungkan Wallet
                </Button>
              </Link>
              <Link href="#features">
                <Button size="lg" variant="outline">
                  Lihat Fitur
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="py-20 bg-muted/30">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold tracking-tight">Alur Transaksi (Smart Contract)</h2>
            <p className="mt-2 text-muted-foreground">
              Setiap tahap divalidasi on-chain. Role tidak boleh melompat status.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 max-w-6xl mx-auto">
            <StatusStep number={1} icon={<ShoppingCart className="h-6 w-6" />} title="1. Buyer Buy" desc="Receiver membuat order & bayar escrow" status={OrderStatus.Paid} role="Receiver" color="blue" />
            <StatusStep number={2} icon={<Package className="h-6 w-6" />} title="2. Seller Accept" desc="Seller terima pesanan" status={OrderStatus.Accepted} role="Seller" color="indigo" />
            <StatusStep number={3} icon={<Factory className="h-6 w-6" />} title="3. Warehouse Pack" desc="Gudang verifikasi & packing + evidence hash" status={OrderStatus.Packed} role="Warehouse" color="purple" />
            <StatusStep number={4} icon={<Truck className="h-6 w-6" />} title="4. Courier Ship → Deliver" desc="Kurir pickup & antar + evidence hash" status={OrderStatus.InTransit} role="Courier" color="orange" />
            <StatusStep number={5} icon={<UserCheck className="h-6 w-6" />} title="5. Buyer Confirm" desc="Receiver konfirmasi → escrow cair ke Seller" status={OrderStatus.Completed} role="Receiver" color="green" />
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold tracking-tight">Teknologi</h2>
            <p className="mt-2 text-muted-foreground">Stack modern, type-safe, dan 100% lokal untuk demo UAS</p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto">
            {[
              { label: "Next.js 15", desc: "App Router, RSC, TS" },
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
                  <CardTitle className="text-lg">{t.label}</CardTitle>
                  <CardDescription>{t.desc}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 bg-muted/30">
        <div className="mx-auto max-w-3xl px-4 text-center">
          <h2 className="text-3xl font-bold tracking-tight">Siap Memulai?</h2>
          <p className="mt-4 text-muted-foreground">
            Jalankan node Hardhat lokal, deploy kontrak, lalu hubungkan wallet di dashboard.
          </p>
          <div className="mt-8 flex items-center justify-center gap-4">
            <Link href="/dashboard">
              <Button size="lg">Buka Dashboard</Button>
            </Link>
            <Button variant="outline" size="lg" render={<a href="https://github.com" target="_blank" rel="noreferrer" />}>
              Dokumentasi
            </Button>
          </div>
        </div>
      </section>

      <footer className="border-t py-8 text-center text-sm text-muted-foreground">
        UAS Blockchain Logistics — Educational Demo Only. Not for real funds.
      </footer>
    </div>
  );
}

function StatusStep({ number, icon, title, desc, status, role }: { number: number; icon: React.ReactNode; title: string; desc: string; status: number; role: string; color: string }) {
  return (
    <Card className="relative flex flex-col items-center text-center py-6 px-1">
      <div className="absolute top-2 left-2 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground text-xs font-bold">{number}</div>
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">{icon}</div>
      <CardHeader className="w-full items-center justify-items-center text-center px-3">
        <CardTitle className="text-base text-center w-full">{title}</CardTitle>
        <CardDescription className="text-center w-full text-xs leading-snug">{desc}</CardDescription>
      </CardHeader>
      <div className="flex items-center justify-center gap-2 mt-2 px-2">
        <Badge variant="secondary" className={getStatusColor(status)}>{getStatusLabel(status)}</Badge>
        <Badge variant="outline" className="text-xs">{role}</Badge>
      </div>
    </Card>
  );
}
