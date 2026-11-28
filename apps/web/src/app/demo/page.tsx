"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertCircle, CheckCircle, Wallet, Database, FileText } from "lucide-react";
import { useDemoRole } from "@/lib/demo-role";

export default function DemoPage() {
  const { role, setRole } = useDemoRole();

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Pengaturan Demo</h1>
        <p className="mt-1 text-muted-foreground">
          Pengaturan lokal untuk presentasi UAS. Perubahan disini hanya berlaku di laptop ini.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Pilih Role Demo</CardTitle>
          <CardDescription>
            Role menentukan menu dan aksi yang disarankan di dashboard. Ini tidak
            menggantikan validasi on-chain lewat MetaMask + smart contract.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">Role aktif:</span>
            <span className="text-sm font-mono font-semibold">{role}</span>
          </div>
          <select
            value={role}
            onChange={(event) => setRole(event.target.value as typeof role)}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="admin">Admin</option>
            <option value="buyer">Buyer</option>
            <option value="seller">Seller</option>
            <option value="warehouse">Warehouse</option>
            <option value="courier">Courier</option>
          </select>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Status Sistem</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3">
              <Wallet className="h-5 w-5" />
              <div>
                <div className="text-sm">MetaMask / Wallet</div>
                <div className="text-xs text-muted-foreground">Koneksi via jendela browser</div>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Database Lokal</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3">
              <Database className="h-5 w-5" />
              <div>
                <div className="text-sm">MySQL Laragon</div>
                <div className="text-xs text-muted-foreground">blockchain_logistics</div>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Bukti File</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3">
              <FileText className="h-5 w-5" />
              <div>
                <div className="text-sm">public/uploads/order-evidence</div>
                <div className="text-xs text-muted-foreground">Hanya tersedia lokal</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Alert>
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Ingat sebelum demo</AlertTitle>
        <AlertDescription className="space-y-2">
          <ul className="list-disc pl-5 space-y-1 text-sm">
            <li>Jalankan Hardhat Local (Terminal 1: <code>npm run node</code>).</li>
            <li>Deploy kontrak (Terminal 2: <code>npm run deploy:local</code>), lalu salin alamat ke <code>.env.local</code>.</li>
            <li>Jalankan Next.js (Terminal 3: <code>cd apps/web && npm run dev</code>) dan buka <code>http://localhost:3000</code>.</li>
            <li>Hubungkan MetaMask ke Hardhat Local (RPC <code>http://127.0.0.1:8545</code>, Chain ID <code>31337</code>).</li>
          </ul>
        </AlertDescription>
      </Alert>
    </main>
  );
}
