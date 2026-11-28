"use client";

import { useCallback, useState } from "react";
import type { Contract, ContractTransactionResponse } from "ethers";
import { useWallet } from "@/lib/wallet";

export type TxPhase = "idle" | "signing" | "pending" | "success" | "error";

export interface TxOutcome {
  hash: string;
  blockNumber: number;
  orderId?: number;
  status?: number;
  evidenceHash?: string;
}

export interface TxState {
  phase: TxPhase;
  message: string | null;
  hash: string | null;
  outcome: TxOutcome | null;
}

const IDLE: TxState = { phase: "idle", message: null, hash: null, outcome: null };

export function describeTxError(error: unknown): string {
  const e = error as {
    shortMessage?: string;
    reason?: string;
    message?: string;
    info?: { error?: { message?: string } };
  };
  const raw =
    e?.reason ??
    e?.info?.error?.message ??
    e?.shortMessage ??
    e?.message ??
    "Transaksi gagal";
  if (/user rejected|ACTION_REJECTED/i.test(raw)) return "Transaksi dibatalkan di wallet.";
  if (/insufficient funds/i.test(raw)) return "Saldo wallet tidak cukup untuk escrow + gas.";
  if (/nonce/i.test(raw)) return "Nonce bentrok. Tunggu transaksi sebelumnya selesai lalu coba lagi.";
  return raw;
}

/**
 * Menjalankan transaksi kontrak dan menunggu receipt.
 * Transaksi hanya dianggap berhasil setelah receipt diterima (bukan setelah sign).
 */
export function useTx() {
  const { contract, signer, address } = useWallet();
  const [state, setState] = useState<TxState>(IDLE);

  const reset = useCallback(() => setState(IDLE), []);

  const send = useCallback(
    async (
      run: (contract: Contract) => Promise<ContractTransactionResponse>
    ): Promise<TxOutcome> => {
      if (!contract || !signer || !address) {
        const message = "Wallet belum terhubung.";
        setState({ phase: "error", message, hash: null, outcome: null });
        throw new Error(message);
      }
      try {
        setState({ phase: "signing", message: "Menunggu konfirmasi di wallet…", hash: null, outcome: null });
        const connected = contract.connect(signer) as Contract;
        const tx = await run(connected);

        setState({ phase: "pending", message: "Transaksi terkirim, menunggu konfirmasi blok…", hash: tx.hash, outcome: null });
        const receipt = await tx.wait();
        if (!receipt) throw new Error("Receipt tidak diterima.");

        let orderId: number | undefined;
        let status: number | undefined;
        let evidenceHash: string | undefined;
        for (const log of receipt.logs) {
          try {
            const parsed = contract.interface.parseLog({ topics: [...log.topics], data: log.data });
            if (parsed?.name === "OrderUpdated") {
              orderId = Number(parsed.args.id);
              status = Number(parsed.args.status);
              evidenceHash = String(parsed.args.evidenceHash);
            }
          } catch {
            // log dari kontrak lain — abaikan
          }
        }

        const outcome: TxOutcome = {
          hash: receipt.hash,
          blockNumber: receipt.blockNumber,
          orderId,
          status,
          evidenceHash,
        };
        setState({ phase: "success", message: "Transaksi terkonfirmasi.", hash: receipt.hash, outcome });
        return outcome;
      } catch (error) {
        const message = describeTxError(error);
        setState({ phase: "error", message, hash: null, outcome: null });
        throw new Error(message);
      }
    },
    [contract, signer, address]
  );

  return { ...state, send, reset, busy: state.phase === "signing" || state.phase === "pending" };
}
