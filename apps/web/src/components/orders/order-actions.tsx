"use client";

import { useState } from "react";
import { useWallet } from "@/lib/wallet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { RefreshCw, Package, CheckCircle, AlertCircle, Truck, UserCheck, Copy } from "lucide-react";
import { getStatusLabel, getStatusColor } from "@/lib/abi";
import { keccak256, toUtf8Bytes } from "ethers";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "cn";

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

interface OrderActionsProps {
  orderId: number;
  order: OnChainOrder;
  actor: "buyer" | "seller" | "warehouse" | "courier" | null;
  evidence: EvidenceRow[];
}

export function OrderActions({
  orderId,
  order,
  actor,
  evidence,
}: OrderActionsProps) {
  const { contract, isConnected } = useWallet();
  const { toast } = useToast();
  const [txMessage, setTxMessage] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  if (!contract) return null;

  function evidenceHash(stage: EvidenceRow["stage"]): { row: EvidenceRow; hash: string } | null {
    const rows = evidence
      .filter((e) => e.stage === stage && e.sha256 && !e.on_chain_tx)
      .sort((a, b) => b.id - a.id);
    if (rows.length === 0) return null;
    return { row: rows[0], hash: rows[0].sha256 };
  }

  function stageHash(stage: EvidenceRow["stage"]): string {
    const ev = evidenceHash(stage);
    if (ev) return ev.hash;
    return keccak256(toUtf8Bytes(`${stage}:${orderId}:${Date.now()}`));
  }

  async function sendTx(
    actionName: string,
    fn: () => Promise<{ wait: () => Promise<{ hash: string }> }>,
    evidenceRowId?: number
  ) {
    if (!contract) return;
    setPendingAction(actionName);
    setTxMessage(null);
    setTxHash(null);
    try {
      const tx = await fn();
      const receipt = await tx.wait();
      if (receipt) {
        const hash = receipt.hash;
        setTxHash(hash);
        setTxMessage(`${actionName} terkonfirmasi di blok #${(receipt as { blockNumber?: number | bigint }).blockNumber ?? "—"}.`);
        if (evidenceRowId) {
          try {
            const { attachEvidenceTx } = await import("@/lib/orders/data");
            await attachEvidenceTx(evidenceRowId, hash);
          } catch {
            // ignore attach error
          }
        }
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
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="text-base font-semibold">Aksi Transaksi</CardTitle>
        <CardDescription className="text-sm">
          Hanya aktor yang berwenang (menurut kontrak) yang bisa mengeksekusi.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-0 space-y-3">
        <div className="flex items-center gap-2 text-sm mb-3">
          <span className="text-muted-foreground">Status:</span>
          <Badge variant="secondary" className={cn(getStatusColor(order.status), "px-2 py-0.5")}>
            {getStatusLabel(order.status)}
          </Badge>
        </div>

        {canAccept && (
          <Button
            className="w-full"
            onClick={() => sendTx("Terima pesanan", () => contract.accept(orderId))}
            disabled={pendingAction === "Terima pesanan" || !isConnected}
          >
            {pendingAction === "Terima pesanan" ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                Menunggu konfirmasi di blok…
              </>
            ) : (
              <>
                <UserCheck className="h-4 w-4 mr-2" />
                Terima pesanan
              </>
            )}
          </Button>
        )}

        {canPack && (
          <>
            <Button
              className="w-full"
              onClick={() =>
                sendTx("Kemas", () => contract.pack(orderId, stageHash("pack")), packEv?.row.id)
              }
              disabled={pendingAction === "Kemas" || !isConnected}
            >
              {pendingAction === "Kemas" ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                  Menunggu konfirmasi di blok…
                </>
              ) : (
                <>
                  <Package className="h-4 w-4 mr-2" />
                  Kemas
                </>
              )}
            </Button>
            <p className="text-xs text-muted-foreground ml-8">
              {packEv
                ? `Memakai hash file ${packEv.hash.slice(0, 8)}…`
                : "Bukti file opsional. Tanpa file, hash otomatis dipakai."}
            </p>
          </>
        )}

        {canShip && (
          <>
            <Button
              className="w-full"
              onClick={() =>
                sendTx("Kirim", () => contract.ship(orderId, stageHash("ship")), shipEv?.row.id)
              }
              disabled={pendingAction === "Kirim" || !isConnected}
            >
              {pendingAction === "Kirim" ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                  Menunggu konfirmasi di blok…
                </>
              ) : (
                <>
                  <Truck className="h-4 w-4 mr-2" />
                  Kirim
                </>
              )}
            </Button>
            <p className="text-xs text-muted-foreground ml-8">
              {shipEv
                ? `Memakai hash file ${shipEv.hash.slice(0, 8)}…`
                : "Bukti file opsional. Tanpa file, hash otomatis dipakai."}
            </p>
          </>
        )}

        {canDeliver && (
          <>
            <Button
              className="w-full"
              onClick={() =>
                sendTx("Antar", () => contract.deliver(orderId, stageHash("deliver")), deliverEv?.row.id)
              }
              disabled={pendingAction === "Antar" || !isConnected}
            >
              {pendingAction === "Antar" ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                  Menunggu konfirmasi di blok…
                </>
              ) : (
                <>
                  <Truck className="h-4 w-4 mr-2" />
                  Antar
                </>
              )}
            </Button>
            <p className="text-xs text-muted-foreground ml-8">
              {deliverEv
                ? `Memakai hash file ${deliverEv.hash.slice(0, 8)}…`
                : "Bukti file opsional. Tanpa file, hash otomatis dipakai."}
            </p>
          </>
        )}

        {canConfirm && (
          <Button
            className="w-full"
            onClick={() => sendTx("Konfirmasi diterima", () => contract.confirm(orderId))}
            disabled={pendingAction === "Konfirmasi diterima" || !isConnected}
          >
            {pendingAction === "Konfirmasi diterima" ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                Menunggu konfirmasi di blok…
              </>
            ) : (
              <>
                <CheckCircle className="h-4 w-4 mr-2" />
                Konfirmasi diterima
              </>
            )}
          </Button>
        )}

        {canCancel && (
          <Button
            className="w-full"
            variant="outline"
            onClick={() => sendTx("Batalkan pesanan", () => contract.cancel(orderId))}
            disabled={pendingAction === "Batalkan pesanan" || !isConnected}
          >
            {pendingAction === "Batalkan pesanan" ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                Menunggu konfirmasi di blok…
              </>
            ) : (
              <>
                <AlertCircle className="h-4 w-4 mr-2" />
                Batalkan pesanan
              </>
            )}
          </Button>
        )}

        {!canAccept && !canPack && !canShip && !canDeliver && !canConfirm && !canCancel && (
          <p className="text-sm text-muted-foreground text-center py-2">
            Tidak ada aksi yang bisa Anda lakukan untuk order ini saat ini.
          </p>
        )}

        {txMessage && (
          <Alert className="border-primary/20 bg-primary/5">
            <AlertDescription className="flex items-start gap-2 text-sm">
              {txHash ? (
                <>
                  <CheckCircle className="h-4 w-4 text-success flex-shrink-0 mt-0.5" />
                  <span className="flex-1">
                    <div>{txMessage}</div>
                    <div className="flex items-center gap-1 mt-1">
                      <code className="font-mono text-xs text-muted-foreground break-all flex-1">{txHash}</code>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 p-0"
                        onClick={() => {
                          navigator.clipboard.writeText(txHash);
                          toast({ title: "Disalin", description: "Tx hash" });
                        }}
                        aria-label="Salin tx hash"
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                  </span>
                </>
              ) : (
                <>
                  <AlertCircle className="h-4 w-4 text-destructive flex-shrink-0 mt-0.5" />
                  <span className="text-destructive">{txMessage}</span>
                </>
              )}
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
