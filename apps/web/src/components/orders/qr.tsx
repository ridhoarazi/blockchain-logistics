"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";

export function QrCanvas({ value, size = 180 }: { value: string; size?: number }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value, { width: size, margin: 1, errorCorrectionLevel: "M" })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Gagal membuat QR");
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!dataUrl) return <div className="h-[180px] w-[180px] animate-pulse rounded-md bg-muted" />;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={dataUrl} alt={`QR tracking ${value}`} width={size} height={size} className="rounded-md bg-white p-2" />
  );
}

export function QrShare({ url, label = "QR tracking order" }: { url: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <QrCanvas value={url} />
      <p className="text-center text-xs text-muted-foreground">{label}</p>
      <code className="max-w-full break-all rounded bg-muted px-2 py-1 text-[11px]">{url}</code>
      <Button type="button" variant="outline" size="sm" onClick={copy}>
        {copied ? "Tersalin" : "Salin link tracking"}
      </Button>
    </div>
  );
}
