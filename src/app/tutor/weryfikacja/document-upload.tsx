"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { submitVerification } from "./actions";

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };

/** Plik idzie prosto do prywatnego bucketu (polityka: tylko własny folder); czyta go wyłącznie admin przez serwer. */
export function DocumentUpload({ tutorId, label }: { tutorId: string; label: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ error?: string; message?: string }>({});
  const [pending, startTransition] = useTransition();

  function upload(file: File) {
    const ext = TYPES[file.type];
    if (!ext) return setStatus({ error: "Wybierz plik PDF, JPG albo PNG." });
    if (file.size > MAX_BYTES) return setStatus({ error: "Plik może mieć najwyżej 10 MB." });
    startTransition(async () => {
      const path = `${tutorId}/${Date.now()}.${ext}`;
      const { error } = await createClient().storage.from("verification-docs").upload(path, file, { contentType: file.type });
      if (error) return setStatus({ error: "Nie udało się wgrać pliku." });
      setStatus(await submitVerification(path));
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" className="self-start" disabled={pending} onClick={() => inputRef.current?.click()}>
        {pending ? "Wysyłanie…" : label}
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload(file);
          e.target.value = "";
        }}
      />
      <FormMessage {...status} />
    </div>
  );
}
