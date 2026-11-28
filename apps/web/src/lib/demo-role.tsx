"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

/**
 * Role demo — HANYA untuk menentukan tampilan dashboard & aksi yang disarankan.
 * Bukan sistem autentikasi. Validasi sebenarnya tetap dilakukan smart contract
 * lewat alamat wallet (setRoles / rolesOf) saat transaksi ditandatangani.
 */
export type DemoRole = "admin" | "buyer" | "seller" | "warehouse" | "courier";

export const DEMO_ROLES: { value: DemoRole; label: string; desc: string }[] = [
  { value: "admin", label: "Admin", desc: "Atur role wallet lain lewat setRoles." },
  { value: "buyer", label: "Buyer", desc: "Buat order dan konfirmasi penerimaan." },
  { value: "seller", label: "Seller", desc: "Terima order dan siapkan barang." },
  { value: "warehouse", label: "Warehouse", desc: "Kemas barang dan unggah bukti packing." },
  { value: "courier", label: "Courier", desc: "Kirim dan antar barang ke penerima." },
];

const STORAGE_KEY = "blockchain-logistics.demo-role";

function isDemoRole(value: string | null): value is DemoRole {
  return value === "admin" || value === "buyer" || value === "seller" || value === "warehouse" || value === "courier";
}

function getInitialRole(): DemoRole {
  if (typeof window !== "undefined") {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (isDemoRole(stored)) return stored;
  }
  return "buyer";
}

interface DemoRoleContextType {
  role: DemoRole;
  setRole: (role: DemoRole) => void;
  label: string;
}

const DemoRoleContext = createContext<DemoRoleContextType | undefined>(undefined);

export function DemoRoleProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<DemoRole>(getInitialRole);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, role);
  }, [role]);

  const setRole = useCallback((next: DemoRole) => {
    setRoleState(next);
  }, []);

  const label = DEMO_ROLES.find((r) => r.value === role)?.label ?? "Buyer";

  return (
    <DemoRoleContext.Provider value={{ role, setRole, label }}>{children}</DemoRoleContext.Provider>
  );
}

export function useDemoRole() {
  const ctx = useContext(DemoRoleContext);
  if (!ctx) throw new Error("useDemoRole harus dipakai di dalam DemoRoleProvider");
  return ctx;
}