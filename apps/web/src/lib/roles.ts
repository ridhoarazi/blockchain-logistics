"use client";

import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@/lib/wallet";
import { fetchAdmin, fetchRoles, sameAddress, type RoleFlags } from "@/lib/chain";

export interface WalletRoles extends RoleFlags {
  isAdmin: boolean;
  isBuyer: boolean;
  hasAnyRole: boolean;
}

const EMPTY: WalletRoles = {
  isSeller: false,
  isWarehouse: false,
  isCourier: false,
  isAdmin: false,
  isBuyer: true,
  hasAnyRole: false,
};

/** Role dibaca langsung dari kontrak — bukan dari database, tidak bisa dipalsukan lewat form. */
export function useWalletRoles() {
  const { address, contract } = useWallet();
  const [roles, setRoles] = useState<WalletRoles | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!address || !contract) {
        setRoles(null);
        return;
      }
      setLoading(true);
      try {
        const [flags, admin] = await Promise.all([
          fetchRoles(address),
          fetchAdmin().catch(() => null),
        ]);
        if (cancelled) return;
        const isAdmin = sameAddress(admin, address);
        setRoles({
          ...flags,
          isAdmin,
          isBuyer: true,
          hasAnyRole: flags.isSeller || flags.isWarehouse || flags.isCourier || isAdmin,
        });
        setError(null);
      } catch (e) {
        if (!cancelled) {
          setRoles(EMPTY);
          setError(e instanceof Error ? e.message : "Gagal membaca role on-chain");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [address, contract, nonce]);

  return { roles, loading, error, refresh };
}

export function roleList(roles: WalletRoles | null): string[] {
  if (!roles) return [];
  const list: string[] = [];
  if (roles.isAdmin) list.push("Admin");
  if (roles.isSeller) list.push("Seller");
  if (roles.isWarehouse) list.push("Warehouse");
  if (roles.isCourier) list.push("Courier");
  if (list.length === 0) list.push("Buyer / Receiver");
  return list;
}
