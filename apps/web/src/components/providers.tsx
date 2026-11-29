"use client";

import { ReactNode } from "react";
import { WalletProvider } from "@/lib/wallet";
import { AuthProvider } from "@/lib/auth-context";
import { Toaster } from "@/components/ui/toast";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <WalletProvider>
      <AuthProvider>
        <Toaster>{children}</Toaster>
      </AuthProvider>
    </WalletProvider>
  );
}