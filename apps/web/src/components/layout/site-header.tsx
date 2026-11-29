"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Wallet, LogOut, Truck, LayoutDashboard, Package, AlertTriangle, LogIn, Menu, X, Copy } from "lucide-react";
import { useWallet, CHAIN_ID } from "@/lib/wallet";
import { useAuth } from "@/lib/auth-context";
import { LinkWalletButton } from "@/components/auth/link-wallet-button";
import { useToast } from "@/components/ui/use-toast";

function short(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function SiteHeader() {
  const router = useRouter();
  const { address, balance, isConnected, hasWallet, connect, disconnect, chainId, switchNetwork } = useWallet();
  const { user, loading: authLoading, logout } = useAuth();
  const { toast } = useToast();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const wrongNetwork = isConnected && chainId !== null && chainId !== CHAIN_ID;

  return (
    <header className="sticky top-0 z-40 border-b bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2 font-semibold text-foreground">
          <Truck className="h-5 w-5 text-primary" />
          <span className="hidden sm:inline">Blockchain Logistics</span>
          <span className="sm:hidden">Logistics</span>
        </Link>

        <nav className="flex-1 flex items-center gap-1 sm:gap-2 lg:justify-start">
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

          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </nav>

        <div className="flex items-center gap-2 lg:gap-3">
          {authLoading ? (
            <Badge variant="outline">Memuat...</Badge>
          ) : user ? (
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="font-mono text-xs">
                {user.email}
              </Badge>
              <Badge variant="outline" className="capitalize hidden sm:inline-flex text-xs">
                {user.role}
              </Badge>
              {user.wallet_address && (
                <div className="flex items-center gap-1.5">
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded-full border bg-card text-xs font-mono">
                    {short(user.wallet_address)}
                    <span className="h-1.5 w-1.5 rounded-full bg-success" />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5 p-0"
                      onClick={() => {
                        navigator.clipboard.writeText(user.wallet_address!);
                        toast({ title: "Disalin", description: "Wallet address" });
                      }}
                      aria-label="Salin alamat wallet"
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  </span>
                </div>
              )}
              {!user.wallet_address && (
                <Badge variant="outline" className="hidden lg:inline-flex text-muted-foreground text-xs">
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

          <div className="flex items-center gap-2 border-l pl-2">
            {isConnected && address ? (
              <div className="flex items-center gap-2">
                <Badge variant={wrongNetwork ? "destructive" : "outline"} className="hidden sm:inline-flex text-xs">
                  Chain {chainId}
                </Badge>
                <div className="flex items-center gap-1.5">
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded-full border bg-card text-xs font-mono">
                    {short(address)}
                    <span className="h-1.5 w-1.5 rounded-full bg-success" />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-5 w-5 p-0"
                      onClick={() => {
                        navigator.clipboard.writeText(address);
                        toast({ title: "Disalin", description: "Wallet address" });
                      }}
                      aria-label="Salin alamat wallet"
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  </span>
                </div>
                {balance !== null && (
                  <Badge variant="outline" className="hidden lg:inline-flex text-xs">
                    {Number(balance).toFixed(4)} ETH
                  </Badge>
                )}
                <Button variant="ghost" size="icon" onClick={disconnect} aria-label="Disconnect wallet">
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                className="gap-2"
                onClick={connect}
                disabled={!hasWallet}
              >
                <Wallet className="h-4 w-4" />
                <span className="hidden md:inline">Hubungkan wallet</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="lg:hidden border-t bg-white px-4 py-3 space-y-2">
          <Link href="/dashboard" className="flex items-center gap-2 px-2 py-2 text-sm" onClick={() => setMobileMenuOpen(false)}>
            <LayoutDashboard className="h-4 w-4" /> Dashboard
          </Link>
          <Link href="/dashboard/orders" className="flex items-center gap-2 px-2 py-2 text-sm" onClick={() => setMobileMenuOpen(false)}>
                      <Package className="h-4 w-4" /> Order
                    </Link>
                    {wrongNetwork && (
            <Button
              variant="outline"
              className="w-full justify-start gap-2 text-destructive"
              onClick={() => { switchNetwork(CHAIN_ID).catch(() => undefined); setMobileMenuOpen(false); }}
            >
              <AlertTriangle className="h-4 w-4" /> Pindah ke Hardhat
            </Button>
          )}
          {!user && !isConnected && (
            <Button size="sm" className="w-full justify-start gap-2" onClick={() => { router.push("/login"); setMobileMenuOpen(false); }}>
              <LogIn className="h-4 w-4" /> Login
            </Button>
          )}
        </div>
      )}
    </header>
  );
}