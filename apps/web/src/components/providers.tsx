"use client";

import { ReactNode } from "react";
import { WalletProvider } from "@/lib/wallet";
import { DemoRoleProvider } from "@/lib/demo-role";
import { AuthProvider } from "@/lib/auth-context";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <WalletProvider>
      <DemoRoleProvider>
        <AuthProvider>{children}</AuthProvider>
      </DemoRoleProvider>
    </WalletProvider>
  );
}