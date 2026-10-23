import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export interface LessonNoteInput {
  topic: string | null;
  wentWell: string | null;
  toImprove: string | null;
  homework: string | null;
  progress: number | null;
  privateNote: string | null;
}

/**
 * Notatka z lekcji klientem korepetytora (RLS). Bez upsert: grant UPDATE na lesson_notes obejmuje
 * tylko kolumny treści, a ON CONFLICT DO UPDATE wymagałby też lesson_id. Najpierw aktualizacja,
 * a gdy notatki jeszcze nie ma, wstawienie. Prywatna część w osobnej tabeli (pełne uprawnienia właściciela).
 */
export async function saveLessonNote(
  supabase: SupabaseClient<Database>,
  tutorId: string,
  lessonId: string,
  note: LessonNoteInput,
): Promise<boolean> {
  const fields = { topic: note.topic, went_well: note.wentWell, to_improve: note.toImprove, homework: note.homework, progress: note.progress };
  const { data: updated, error } = await supabase.from("lesson_notes").update(fields).eq("lesson_id", lessonId).select("id");
  if (error) return false;
  if (!updated?.length) {
    const { error: insertError } = await supabase.from("lesson_notes").insert({ lesson_id: lessonId, ...fields });
    if (insertError) return false;
  }

  if (note.privateNote) {
    const { error: privateError } = await supabase
      .from("lesson_private_notes")
      .upsert({ lesson_id: lessonId, tutor_id: tutorId, body: note.privateNote }, { onConflict: "lesson_id" });
    if (privateError) return false;
  } else {
    await supabase.from("lesson_private_notes").delete().eq("lesson_id", lessonId);
  }
  return true;
}
