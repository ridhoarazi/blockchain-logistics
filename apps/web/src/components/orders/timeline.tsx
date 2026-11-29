"use client";

import { cn } from "cn";
import { Check, Package, Truck, UserCheck, Circle, CircleDot } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { OrderStatus } from "@/lib/abi";

const steps = [
  { key: "paid", label: "Dibayar", icon: UserCheck, status: OrderStatus.Paid },
  { key: "accepted", label: "Diterima seller", icon: Package, status: OrderStatus.Accepted },
  { key: "packed", label: "Dikemas", icon: Package, status: OrderStatus.Packed },
  { key: "in_transit", label: "Dikirim", icon: Truck, status: OrderStatus.InTransit },
  { key: "delivered", label: "Diantar", icon: Truck, status: OrderStatus.Delivered },
  { key: "completed", label: "Selesai", icon: UserCheck, status: OrderStatus.Completed },
] as const;

type StepKey = (typeof steps)[number]["key"];

interface TimelineProps {
  currentStatus: number;
  evidenceHashes?: Partial<Record<StepKey, string>>;
  cancelled?: boolean;
}

export function Timeline({ currentStatus, evidenceHashes, cancelled }: TimelineProps) {
  if (cancelled) {
    return (
      <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-4">
        <div className="flex items-center gap-2 text-destructive">
          <Circle className="h-5 w-5" />
          <span className="font-medium">Order dibatalkan</span>
        </div>
      </div>
    );
  }

  const getStepIndex = (status: number): number => {
    const statusOrder: number[] = [
      OrderStatus.Paid,
      OrderStatus.Accepted,
      OrderStatus.Packed,
      OrderStatus.InTransit,
      OrderStatus.Delivered,
      OrderStatus.Completed,
    ];
    return statusOrder.indexOf(status);
  };

  const currentIndex = getStepIndex(currentStatus);

  return (
    <div className="relative">
      <div className="absolute left-[14px] top-0 bottom-0 w-0.5 bg-border" aria-hidden="true" />
      <div className="space-y-6" role="list" aria-label="Timeline pengiriman">
        {steps.map((step, index) => {
          const isPast = index < currentIndex;
          const isCurrent = index === currentIndex;
          const isFuture = index > currentIndex;
          const hash = evidenceHashes?.[step.key];

          return (
            <div key={step.key} className="relative flex gap-3" role="listitem">
              <div className="relative flex h-7 w-7 items-center justify-center flex-shrink-0">
                <div
                  className={cn(
                    "rounded-full border-2 transition-all",
                    isPast && "bg-success border-success text-success-foreground",
                    isCurrent && "bg-background border-primary ring-4 ring-primary/20",
                    isFuture && "bg-background border-border"
                  )}
                >
                  {isPast ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : isCurrent ? (
                    <CircleDot className="h-2.5 w-2.5 text-primary" />
                  ) : (
                    <Circle className="h-2.5 w-2.5 text-muted-foreground" />
                  )}
                </div>
              </div>
              <div className="flex-1 min-w-0 pt-1">
                <div className="flex items-baseline gap-2">
                  <span
                    className={cn(
                      "text-sm font-medium",
                      isPast || isCurrent ? "text-foreground" : "text-muted-foreground"
                    )}
                  >
                    {step.label}
                  </span>
                  {hash && (
                    <Badge variant="secondary" className="font-mono text-[11px] px-1.5 py-0.5">
                      {hash.slice(0, 8)}…
                    </Badge>
                  )}
                </div>
                <p
                  className={cn(
                    "text-sm mt-0.5",
                    isPast || isCurrent ? "text-muted-foreground" : "text-muted-foreground/60"
                  )}
                >
                  {isPast
                    ? "Selesai"
                    : isCurrent
                    ? "Sedang diproses"
                    : "Menunggu"}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}