"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { BrowserProvider, Contract, JsonRpcSigner, formatEther } from "ethers";
import { LogisticsABI, TARGET_CHAIN_ID } from "./abi";

interface WalletContextType {
  provider: BrowserProvider | null;
  signer: JsonRpcSigner | null;
  address: string | null;
  chainId: number | null;
  contract: Contract | null;
  balance: string | null;
  isConnected: boolean;
  hasWallet: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  switchNetwork: (targetChainId: number) => Promise<void>;
}

const WalletContext = createContext<WalletContextType | undefined>(undefined);

const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ?? "";

export function WalletProvider({ children }: { children: ReactNode }) {
  const [provider, setProvider] = useState<BrowserProvider | null>(null);
  const [signer, setSigner] = useState<JsonRpcSigner | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [contract, setContract] = useState<Contract | null>(null);
  const [balance, setBalance] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [hasWallet, setHasWallet] = useState(false);

  // Sinkronisasi provider wallet yang di-inject browser (MetaMask, dsb.).
  // setState di sini diperlukan: provider hanya tersedia setelah mount di browser.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const eth = (window as unknown as Record<string, unknown>).ethereum;
    if (!eth) return;
    setHasWallet(true);
    const prov = new BrowserProvider(eth as never);
    setProvider(prov);
    // Sesi wallet yang masih aktif di MetaMask — jaga agar refresh tidak memutus koneksi.
    void (async () => {
      try {
        const accounts: string[] = await prov.send("eth_requestAccounts", []);
        if (accounts.length > 0) {
          const s = await prov.getSigner();
          const addr = await s.getAddress();
          const bal = await prov.getBalance(addr);
          const net = await prov.getNetwork();
          setSigner(s);
          setAddress(addr);
          setBalance(formatEther(bal));
          setChainId(Number(net.chainId));
          setIsConnected(true);
        }
      } catch {
        // Belum ada akun yang diizinkan — tunggu user klik Connect Wallet.
      }
    })();
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!provider || !CONTRACT_ADDRESS) return;
    // Contract WAJIB memakai signer untuk transaksi tulis (buy/accept/pack/ship/deliver/confirm/cancel).
    // Tanpa signer, ethers menolak mengirim transaksi ("runner does not support sending transactions").
    setContract(new Contract(CONTRACT_ADDRESS, LogisticsABI, signer ?? provider));
  }, [provider, signer]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Reaksi terhadap perubahan akun / jaringan dari wallet (MetaMask).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const eth = (window as unknown as Record<string, unknown>).ethereum as
      | {
          on?: (event: string, cb: (...args: never[]) => void) => void;
          removeListener?: (event: string, cb: (...args: never[]) => void) => void;
        }
      | undefined;
    if (!eth?.on) return;

    const handleAccountsChanged = (accounts: string[]) => {
      if (!accounts || accounts.length === 0) {
        setSigner(null);
        setAddress(null);
        setBalance(null);
        setIsConnected(false);
        return;
      }
      void (async () => {
        if (!provider) return;
        try {
          const s = await provider.getSigner();
          const addr = await s.getAddress();
          const bal = await provider.getBalance(addr);
          const net = await provider.getNetwork();
          setSigner(s);
          setAddress(addr);
          setBalance(formatEther(bal));
          setChainId(Number(net.chainId));
          setIsConnected(true);
        } catch {
          setSigner(null);
          setAddress(null);
          setIsConnected(false);
        }
      })();
    };

    const handleChainChanged = () => {
      // Muat ulang state jaringan; signer/provider perlu disegarkan.
      void (async () => {
        if (!provider) return;
        try {
          const net = await provider.getNetwork();
          setChainId(Number(net.chainId));
          const s = await provider.getSigner();
          const addr = await s.getAddress();
          const bal = await provider.getBalance(addr);
          setSigner(s);
          setAddress(addr);
          setBalance(formatEther(bal));
          setIsConnected(true);
        } catch {
          // wallet berpindah ke jaringan tanpa akun aktif — biarkan state apa adanya
        }
      })();
    };

    eth.on("accountsChanged", handleAccountsChanged as never);
    eth.on("chainChanged", handleChainChanged as never);
    return () => {
      eth.removeListener?.("accountsChanged", handleAccountsChanged as never);
      eth.removeListener?.("chainChanged", handleChainChanged as never);
    };
  }, [provider]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const connect = async () => {
    if (!provider) return;
    try {
      const accounts: string[] = await provider.send("eth_requestAccounts", []);
      if (accounts.length === 0) return;
      const s = await provider.getSigner();
      const addr = await s.getAddress();
      const bal = await provider.getBalance(addr);
      const net = await provider.getNetwork();
      setSigner(s);
      setAddress(addr);
      setBalance(formatEther(bal));
      setChainId(Number(net.chainId));
      setIsConnected(true);
    } catch {
      // User menolak permintaan koneksi di wallet — biarkan state belum terhubung.
    }
  };

  const disconnect = () => {
    setSigner(null);
    setAddress(null);
    setBalance(null);
    setChainId(null);
    setIsConnected(false);
  };

  const switchNetwork = async (target: number) => {
    if (!provider) return;
    try {
      await provider.send("wallet_switchEthereumChain", [{ chainId: `0x${target.toString(16)}` }]);
    } catch (e) {
      const err = e as { code?: number };
      if (err.code === 4902) {
        console.warn("Network belum ada di wallet. Tambahkan manual:", target);
      }
      throw e;
    }
  };

  return (
    <WalletContext.Provider
      value={{
        provider,
        signer,
        address,
        chainId,
        contract,
        balance,
        isConnected,
        hasWallet,
        connect,
        disconnect,
        switchNetwork,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet harus dipakai di dalam WalletProvider");
  return ctx;
}

export { TARGET_CHAIN_ID as CHAIN_ID };
