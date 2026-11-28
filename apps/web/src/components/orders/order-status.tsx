"use client";

import { Badge } from "@/components/ui/badge";
import { getStatusColor, getStatusLabel } from "@/lib/abi";
import { sameAddress, shortAddress, type OrderEvent } from "@/lib/chain";
import type { OnChainOrder } from "@/lib/abi";

export function StatusBadge({ status }: { status: number }) {
  return (
    <Badge variant="secondary" className={getStatusColor(status)}>
      {getStatusLabel(status)}
    </Badge>
  );
}

const STEPS = [
  { status: 1, label: "Paid — escrow dibayar buyer" },
  { status: 2, label: "Accepted — seller menerima order" },
  { status: 3, label: "Packed — warehouse mengemas + bukti" },
  { status: 4, label: "In Transit — courier mengirim + bukti" },
  { status: 5, label: "Delivered — paket sampai + bukti" },
  { status: 6, label: "Completed — buyer konfirmasi, escrow cair" },
];

export function actorRole(actor: string, order: OnChainOrder): string {
  if (sameAddress(actor, order.buyer)) return "Buyer / Receiver";
  if (sameAddress(actor, order.seller)) return "Seller";
  if (sameAddress(actor, order.warehouse)) return "Warehouse";
  if (sameAddress(actor, order.courier)) return "Courier";
  return "Actor";
}

export function OrderTimeline({ order, events }: { order: OnChainOrder; events: OrderEvent[] }) {
  if (order.status === 7) {
    return (
      <div className="space-y-2 text-sm">
        <p className="font-medium text-destructive">Order dibatalkan (refund penuh ke buyer).</p>
        {events.length > 0 && (
          <ul className="space-y-1 text-muted-foreground">
            {events.map((e) => (
              <li key={`${e.txHash}-${e.status}`}>
                Block #{e.blockNumber} · {actorRole(e.actor, order)} · {shortAddress(e.actor)}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <ol className="space-y-4">
      {STEPS.map((step) => {
        const event = events.find((e) => e.status === step.status);
        const done = order.status >= step.status;
        return (
          <li key={step.status} className="flex gap-3">
            <span
              className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
                done
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-muted-foreground/40 text-muted-foreground"
              }`}
              aria-hidden
            >
              {done ? "✓" : step.status}
            </span>
            <div className="space-y-0.5">
              <p className={done ? "text-sm font-medium" : "text-sm text-muted-foreground"}>
                {step.label}
              </p>
              {event ? (
                <p className="text-xs text-muted-foreground">
                  Block #{event.blockNumber} · {shortAddress(event.actor)}
                  {event.evidenceHash && event.evidenceHash !== `0x${"0".repeat(64)}` && (
                    <>
                      {" · hash "}
                      <span className="font-mono">{`${event.evidenceHash.slice(0, 10)}…`}</span>
                    </>
                  )}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground/70">Belum terjadi</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
