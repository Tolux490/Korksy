"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { FormMessage } from "@/components/form-message";
import { TutorAvatar } from "@/components/tutor-avatar";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { savePhoto } from "../actions";

const MAX_BYTES = 2 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/**
 * Zdjęcie trafia z przeglądarki prosto do Supabase Storage (polityka pozwala
 * pisać tylko do folderu = id korepetytora), a serwer zapisuje tylko adres.
 */
export function PhotoUpload({ tutorId, name, photoUrl }: { tutorId: string; name: string; photoUrl: string | null }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ error?: string; message?: string }>({});
  const [pending, startTransition] = useTransition();

  function upload(file: File) {
    const ext = TYPES[file.type];
    if (!ext) return setStatus({ error: "Wybierz zdjęcie JPG, PNG albo WebP." });
    if (file.size > MAX_BYTES) return setStatus({ error: "Zdjęcie może mieć najwyżej 2 MB." });

    startTransition(async () => {
      const supabase = createClient();
      const path = `${tutorId}/${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("tutor-photos").upload(path, file, { contentType: file.type });
      if (error) return setStatus({ error: "Nie udało się wgrać zdjęcia." });
      const { data } = supabase.storage.from("tutor-photos").getPublicUrl(path);
      setStatus(await savePhoto(data.publicUrl));
      router.refresh();
    });
  }

  return (
    <div className="flex items-center gap-4">
      <TutorAvatar name={name || "?"} photoUrl={photoUrl} size="lg" />
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Zdjęcie profilowe</p>
        <p className="text-muted-foreground text-xs">Wyraźna twarz, dobre światło. JPG/PNG/WebP do 2 MB.</p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => inputRef.current?.click()}>
            {pending ? "Wgrywanie…" : photoUrl ? "Zmień" : "Dodaj zdjęcie"}
          </Button>
          {photoUrl && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  setStatus(await savePhoto(null));
                  router.refresh();
                })
              }
            >
              Usuń
            </Button>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) upload(file);
            e.target.value = "";
          }}
        />
        <FormMessage {...status} />
      </div>
    </div>
  );
}
