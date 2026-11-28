"use client";

import { useState } from "react";
import { useWallet } from "@/lib/wallet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { RefreshCw, Package, CheckCircle, AlertCircle } from "lucide-react";
import { getStatusLabel, getStatusColor } from "@/lib/abi";

type OnChainOrder = {
  buyer: string;
  seller: string;
  warehouse: string;
  courier: string;
  amount: bigint;
  status: number;
  evidenceHash: string;
};

type EvidenceRow = {
  id: number;
  order_id: number;
  stage: "pack" | "ship" | "deliver" | "receive";
  uploader_address: string;
  file_name: string;
  file_path: string;
  sha256: string;
  on_chain_tx: string | null;
};

function short(addr: string) {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

interface OrderActionsProps {
  orderId: number;
  order: OnChainOrder;
  address: string;
  actor: "buyer" | "seller" | "warehouse" | "courier" | null;
  evidence: EvidenceRow[];
  onTxAttached: (evidenceId: number, txHash: string) => Promise<void>;
}

export function OrderActions({
  orderId,
  order,
  address,
  actor,
  evidence,
  onTxAttached,
}: OrderActionsProps) {
  const { contract, isConnected } = useWallet();
  const [txMessage, setTxMessage] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  if (!contract) return null;

  function evidenceHash(stage: EvidenceRow["stage"]): { row: EvidenceRow; hash: string } | null {
    const rows = evidence
      .filter((e) => e.stage === stage && e.sha256 && !e.on_chain_tx)
      .sort((a, b) => b.id - a.id);
    if (rows.length === 0) return null;
    return { row: rows[0], hash: rows[0].sha256 };
  }

  async function sendTx(
    actionName: string,
    fn: () => Promise<{ wait: () => Promise<{ hash: string }> }>
  ) {
    if (!contract) return;
    setPendingAction(actionName);
    setTxMessage(null);
    try {
      const tx = await fn();
      const receipt = await tx.wait() as { blockNumber: number; hash: string } | null;
      if (receipt) {
        setTxMessage(`${actionName} terkonfirmasi di blok #${receipt.blockNumber}. Tx: ${receipt.hash}`);
      }
    } catch (e) {
      setTxMessage(e instanceof Error ? e.message : `Gagal ${actionName}`);
    } finally {
      setPendingAction(null);
    }
  }

  const canAccept = actor === "seller" && order.status === 1;
  const canPack = actor === "warehouse" && order.status === 2;
  const canShip = actor === "courier" && order.status === 3;
  const canDeliver = actor === "courier" && order.status === 4;
  const canConfirm = actor === "buyer" && order.status === 5;
  const canCancel = actor === "buyer" && order.status === 1;

  const packEv = evidenceHash("pack");
  const shipEv = evidenceHash("ship");
  const deliverEv = evidenceHash("deliver");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Aksi Transaksi</CardTitle>
        <CardDescription>
          Hanya aktor yang berwenang (menurut kontrak) yang bisa mengeksekusi.
          Status saat ini:
          <Badge variant="secondary" className={getStatusColor(order.status)}>
            {getStatusLabel(order.status)}
          </Badge>
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-4 space-y-3">
        {canAccept && (
          <Button
            className="w-full"
            onClick={() => sendTx("Accept", () => contract.accept(orderId))}
            disabled={pendingAction === "Accept" || !isConnected}
          >
            {pendingAction === "Accept" ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <Package className="h-4 w-4" />
            )}
            Terima Order (Accept)
          </Button>
        )}

        {canPack && (
          <>
            {packEv ? (
              <Button
                className="w-full"
                onClick={() => sendTx("Pack", () => contract.pack(orderId, packEv.hash))}
                disabled={pendingAction === "Pack" || !isConnected}
              >
                {pendingAction === "Pack" ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Package className="h-4 w-4" />
                )}
                Kemas Barang (Pack) — hash {packEv.hash.slice(0, 10)}…
              </Button>
            ) : (
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Bukti packing belum ada</AlertTitle>
                <AlertDescription>
                  Upload bukti packing di bagian &quot;Bukti Pengiriman&quot; terlebih dahulu.
                </AlertDescription>
              </Alert>
            )}
          </>
        )}

        {canShip && (
          <>
            {shipEv ? (
              <Button
                className="w-full"
                onClick={() => sendTx("Ship", () => contract.ship(orderId, shipEv.hash))}
                disabled={pendingAction === "Ship" || !isConnected}
              >
                {pendingAction === "Ship" ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Package className="h-4 w-4" />
                )}
                Kirim Barang (Ship) — hash {shipEv.hash.slice(0, 10)}…
              </Button>
            ) : (
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Bukti pengiriman belum ada</AlertTitle>
                <AlertDescription>
                  Upload bukti pengiriman (ship) di bagian &quot;Bukti Pengiriman&quot;.
                </AlertDescription>
              </Alert>
            )}
          </>
        )}

        {canDeliver && (
          <>
            {deliverEv ? (
              <Button
                className="w-full"
                onClick={() => sendTx("Deliver", () => contract.deliver(orderId, deliverEv.hash))}
                disabled={pendingAction === "Deliver" || !isConnected}
              >
                {pendingAction === "Deliver" ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Package className="h-4 w-4" />
                )}
                Antarkan Barang (Deliver) — hash {deliverEv.hash.slice(0, 10)}…
              </Button>
            ) : (
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Bukti penerimaan kurir belum ada</AlertTitle>
                <AlertDescription>
                  Upload bukti deliver di bagian &quot;Bukti Pengiriman&quot;.
                </AlertDescription>
              </Alert>
            )}
          </>
        )}

        {canConfirm && (
          <Button
            className="w-full"
            variant="default"
            onClick={() => sendTx("Confirm", () => contract.confirm(orderId))}
            disabled={pendingAction === "Confirm" || !isConnected}
          >
            {pendingAction === "Confirm" ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle className="h-4 w-4" />
            )}
            Konfirmasi & Cairkan Escrow (Confirm)
          </Button>
        )}

        {canCancel && (
          <Button
            className="w-full"
            variant="destructive"
            onClick={() => sendTx("Cancel", () => contract.cancel(orderId))}
            disabled={pendingAction === "Cancel" || !isConnected}
          >
            {pendingAction === "Cancel" ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <AlertCircle className="h-4 w-4" />
            )}
            Batalkan Order & Refund (Cancel)
          </Button>
        )}

        {!canAccept && !canPack && !canShip && !canDeliver && !canConfirm && !canCancel && (
          <p className="text-sm text-muted-foreground">
            Tidak ada aksi yang bisa Anda lakukan untuk order ini saat ini.
          </p>
        )}

        {txMessage && (
          <Alert>
            <AlertDescription className="font-mono text-xs">{txMessage}</AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
