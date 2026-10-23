"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Link zaproszenia + kod QR (SVG wygenerowany na serwerze). */
export function InviteLink({ url, qrSvg }: { url: string; qrSvg: string }) {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <code className="bg-muted min-w-0 flex-1 truncate rounded px-2 py-1 text-xs">{url}</code>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label="Kopiuj link"
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopied(true);
          }}
        >
          {copied ? <Check /> : <Copy />}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setShowQr((v) => !v)}>
          {showQr ? "Ukryj QR" : "QR"}
        </Button>
      </div>
      {showQr && (
        // SVG z biblioteki qrcode (tylko nasz URL), bez treści użytkownika
        <div className="w-40 rounded-lg border bg-white p-2" dangerouslySetInnerHTML={{ __html: qrSvg }} />
      )}
    </div>
  );
}
