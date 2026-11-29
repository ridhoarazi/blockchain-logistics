"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Wallet, LogOut, Truck, LayoutDashboard, Package, Settings2, AlertTriangle, LogIn } from "lucide-react";
import { useWallet, CHAIN_ID } from "@/lib/wallet";
import { DemoRoleSelect } from "@/components/layout/demo-role-select";
import { useAuth } from "@/lib/auth-context";
import { LinkWalletButton } from "@/components/auth/link-wallet-button";

function short(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function SiteHeader() {
  const router = useRouter();
  const { address, balance, isConnected, hasWallet, connect, disconnect, chainId, switchNetwork } =
    useWallet();
  const { user, loading: authLoading, logout } = useAuth();
  const wrongNetwork = isConnected && chainId !== null && chainId !== CHAIN_ID;

  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <Truck className="h-5 w-5 text-primary" />
          <span className="hidden sm:inline">Blockchain Logistics</span>
          <span className="sm:hidden">Logistics</span>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          <Link href="/dashboard">
            <Button variant="ghost" size="sm" className="gap-2">
              <LayoutDashboard className="h-4 w-4" />
              <span className="hidden md:inline">Dashboard</span>
            </Button>
          </Link>
          <Link href="/dashboard/orders">
            <Button variant="ghost" size="sm" className="gap-2">
              <Package className="h-4 w-4" />
              <span className="hidden md:inline">Order</span>
            </Button>
          </Link>
          <Link href="/demo">
            <Button variant="ghost" size="sm" className="gap-2">
              <Settings2 className="h-4 w-4" />
              <span className="hidden md:inline">Pengaturan Demo</span>
            </Button>
          </Link>

          <DemoRoleSelect className="ml-1" />

          {wrongNetwork && (
            <Button
              size="sm"
              variant="outline"
              className="gap-2 text-destructive"
              onClick={() => switchNetwork(CHAIN_ID).catch(() => undefined)}
            >
              <AlertTriangle className="h-4 w-4" />
              <span className="hidden lg:inline">Pindah ke Hardhat</span>
            </Button>
          )}

          <div className="flex items-center gap-2 ml-2 border-l pl-2">
            {authLoading ? (
              <Badge variant="outline">Memuat...</Badge>
            ) : user ? (
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="font-mono">
                  {user.email}
                </Badge>
                <Badge variant="outline" className="capitalize hidden sm:inline-flex">
                  {user.role}
                </Badge>
                {user.wallet_address && (
                  <Badge variant="outline" className="font-mono hidden lg:inline-flex">
                    {short(user.wallet_address)}
                  </Badge>
                )}
                {!user.wallet_address && (
                  <Badge variant="outline" className="hidden lg:inline-flex text-muted-foreground">
                    Wallet belum tertaut
                  </Badge>
                )}
                <LinkWalletButton />
                <Button variant="ghost" size="icon" onClick={logout} aria-label="Logout">
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            ) : (
                          <Button size="sm" className="gap-2" onClick={() => router.push("/login")}>
                            <LogIn className="h-4 w-4" />
                            <span className="hidden md:inline">Login</span>
                          </Button>
                        )}
          </div>

          <div className="flex items-center gap-2 ml-2 border-l pl-2">
            {isConnected && address ? (
              <div className="flex items-center gap-2">
                <Badge variant={wrongNetwork ? "destructive" : "outline"} className="hidden sm:inline-flex">
                  Chain {chainId}
                </Badge>
                <Badge variant="secondary" className="font-mono">
                  {short(address)}
                </Badge>
                {balance !== null && (
                  <Badge variant="outline" className="hidden lg:inline-flex">
                    {Number(balance).toFixed(4)} ETH
                  </Badge>
                )}
                <Button variant="ghost" size="icon" onClick={disconnect} aria-label="Disconnect wallet">
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <Button size="sm" className="gap-2" onClick={connect} disabled={!hasWallet}>
                <Wallet className="h-4 w-4" />
                {hasWallet ? "Connect Wallet" : "Wallet not found"}
              </Button>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}