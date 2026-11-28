"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fetchAdmin, fetchRoles, isContractConfigured, sameAddress, shortAddress } from "@/lib/chain";
import { useTx } from "@/lib/orders/use-tx";
import { useWallet } from "@/lib/wallet";

export default function AdminRolesPage() {
  const { address, isConnected, hasWallet, connect, chainId } = useWallet();
  const tx = useTx();
  const [admin, setAdmin] = useState<string | null>(null);
  const [target, setTarget] = useState("");
  const [roles, setRoles] = useState<{ isSeller: boolean; isWarehouse: boolean; isCourier: boolean } | null>(null);
  const [form, setForm] = useState({ seller: false, warehouse: false, courier: false });
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isAdmin = sameAddress(admin, address);
  const validAddress = /^0x[0-9a-fA-F]{40}$/.test(target.trim());

  const loadAdmin = useCallback(async () => {
    try {
      setAdmin(await fetchAdmin());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membaca admin kontrak");
    }
  }, []);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- pemuatan awal saat mount */
    if (isContractConfigured) loadAdmin();
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [loadAdmin]);

  async function loadRoles(addr: string) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) {
      setRoles(null);
      return;
    }
    try {
      const flags = await fetchRoles(addr);
      setRoles(flags);
      setForm({ seller: flags.isSeller, warehouse: flags.isWarehouse, courier: flags.isCourier });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membaca role");
    }
  }

  async function submit() {
    setConfirming(false);
    setError(null);
    setNotice(null);
    try {
      const outcome = await tx.send((c) =>
        c.setRoles(target.trim(), form.seller, form.warehouse, form.courier)
      );
      setNotice(`setRoles terkonfirmasi di blok #${outcome.blockNumber}.`);
      await loadRoles(target.trim());
    } catch {
      // error ditampilkan lewat tx.message
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold tracking-tight">Admin: Atur Role</h1>
          <Badge variant="outline">on-chain</Badge>
        </div>

        {!hasWallet && (
          <Alert variant="destructive">
            <AlertTitle>Wallet tidak terdeteksi</AlertTitle>
            <AlertDescription>Install MetaMask lalu muat ulang halaman.</AlertDescription>
          </Alert>
        )}

        {!isConnected && hasWallet && (
          <Card>
            <CardHeader>
              <CardTitle>Hubungkan wallet admin</CardTitle>
              <CardDescription>Hanya akun admin kontrak yang dapat memanggil setRoles().</CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={connect}>Connect Wallet</Button>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Admin kontrak</CardTitle>
            <CardDescription>
              {admin ? (
                <>
                  <span className="font-mono">{admin}</span>
                  {isAdmin ? " — wallet terhubung adalah admin" : " — wallet terhubung bukan admin"}
                </>
              ) : (
                "Memuat alamat admin…"
              )}
            </CardDescription>
          </CardHeader>
        </Card>

        {isConnected && !isAdmin && (
          <Alert variant="destructive">
            <AlertTitle>Bukan admin</AlertTitle>
            <AlertDescription>
              Wallet <code>{shortAddress(address)}</code> bukan admin kontrak. Transaksi setRoles akan
              revert dengan <code>admin only</code>.
            </AlertDescription>
          </Alert>
        )}

        {chainId !== null && chainId !== 31337 && (
          <Alert variant="destructive">
            <AlertTitle>Jaringan salah</AlertTitle>
            <AlertDescription>Chain {chainId}; gunakan Hardhat local (31337).</AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">setRoles(account, seller, warehouse, courier)</CardTitle>
            <CardDescription>
              Role yang dicentang dicatat langsung di kontrak dan menjadi dasar otorisasi transaksi.
              Role aplikasi mengikuti kontrak — tidak ada role terpisah di database.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="account">Alamat akun</Label>
              <Input
                id="account"
                placeholder="0x…"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                onBlur={() => loadRoles(target.trim())}
              />
              {validAddress && roles && (
                <p className="text-xs text-muted-foreground">
                  Role saat ini: seller {String(roles.isSeller)} · warehouse {String(roles.isWarehouse)} · courier{" "}
                  {String(roles.isCourier)}
                </p>
              )}
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <Checkbox label="Seller" checked={form.seller} onChange={(v) => setForm({ ...form, seller: v })} />
              <Checkbox
                label="Warehouse"
                checked={form.warehouse}
                onChange={(v) => setForm({ ...form, warehouse: v })}
              />
              <Checkbox label="Courier" checked={form.courier} onChange={(v) => setForm({ ...form, courier: v })} />
            </div>

            {confirming ? (
              <div className="space-y-2">
                <Alert>
                  <AlertTitle>Konfirmasi transaksi</AlertTitle>
                  <AlertDescription>
                    Kirim <code>setRoles</code> untuk {shortAddress(target)}? Perubahan role langsung berlaku
                    on-chain dan tidak dapat dibatalkan.
                  </AlertDescription>
                </Alert>
                <div className="flex gap-2">
                  <Button onClick={submit} disabled={tx.busy}>
                    Ya, kirim transaksi
                  </Button>
                  <Button variant="outline" onClick={() => setConfirming(false)}>
                    Batal
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                onClick={() => setConfirming(true)}
                disabled={!validAddress || !isConnected || tx.busy}
              >
                {tx.busy ? "Memproses…" : "Kirim setRoles"}
              </Button>
            )}

            {tx.phase !== "idle" && (
              <Alert variant={tx.phase === "error" ? "destructive" : undefined}>
                <AlertDescription>
                  {tx.phase === "signing" && "Menunggu tanda tangan wallet…"}
                  {tx.phase === "pending" && `Menunggu konfirmasi blok (${tx.hash?.slice(0, 10)}…)…`}
                  {tx.phase === "success" && "Transaksi terkonfirmasi."}
                  {tx.phase === "error" && tx.message}
                </AlertDescription>
              </Alert>
            )}

            {notice && (
              <Alert>
                <AlertDescription>{notice}</AlertDescription>
              </Alert>
            )}
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4"
      />
      {label}
    </label>
  );
}
