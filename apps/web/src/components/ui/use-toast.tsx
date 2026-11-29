"use client";

import type { ReactNode } from "react";
import { toast as toastManager } from "@/components/ui/toast";

export type ToastOptions = {
  title?: ReactNode;
  description?: ReactNode;
  /** "destructive" maps to the base-ui "error" toast type. */
  variant?: "default" | "destructive";
  type?: string;
  timeout?: number;
};

/**
 * Adapter over the base-ui toast manager (components/ui/toast.tsx) that keeps the
 * familiar `const { toast } = useToast(); toast({ title, description })` call shape
 * used across the app. The <Toaster /> must be mounted in the provider tree.
 */
export function useToast() {
  return {
    toast: ({ title, description, variant, type, timeout }: ToastOptions) =>
      toastManager.add({
        title,
        description,
        type: type ?? (variant === "destructive" ? "error" : undefined),
        timeout,
      }),
  };
}
