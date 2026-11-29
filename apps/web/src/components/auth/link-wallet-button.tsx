"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Link2 } from "lucide-react";
import { useWallet } from "@/lib/wallet";
import { useAuth } from "@/lib/auth-context";

/**
 * Tombol "Tautkan wallet":
 * 1. GET /api/auth/wallet/nonce → pesan berisi nonce
 * 2. signer.signMessage(pesan) → signature
 * 3. POST /api/auth/wallet { address, signature }
 * 4. refresh() → /api/auth/me menampilkan wallet_address terbaru dari DB
 *
 * Hanya tampil jika user login, wallet browser terhubung, dan wallet itu belum
 * tertaut ke akun (atau berbeda dari yang tersimpan).
 */
export function LinkWalletButton() {
  const { address, signer } = useWallet();
  const { user, refresh } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!user || !address) return null;
  const linked =
    !!user.wallet_address && user.wallet_address.toLowerCase() === address.toLowerCase();
  if (linked) return null;

  async function link() {
    if (!signer || !address) return;
    setBusy(true);
    setError(null);
    try {
      const nonceRes = await fetch("/api/auth/wallet/nonce");
      const nonceData = (await nonceRes.json()) as { message?: string; error?: string };
      if (!nonceRes.ok || !nonceData.message) {
        throw new Error(nonceData.error ?? "Gagal mengambil nonce.");
      }
      const signature = await signer.signMessage(nonceData.message);
      const res = await fetch("/api/auth/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address, signature }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Gagal menautkan wallet.");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menautkan wallet.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="outline" className="gap-2" onClick={link} disabled={busy || !signer}>
        <Link2 className="h-4 w-4" />
        {busy ? "Menautkan..." : "Tautkan wallet"}
      </Button>
      {error && (
        <span className="max-w-[220px] truncate text-xs text-destructive" title={error}>
          {error}
        </span>
      )}
    </div>
  );
}
