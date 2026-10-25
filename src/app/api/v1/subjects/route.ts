import { apiJson } from "@/lib/api";
import type { SubjectItem } from "@/lib/api-types";
import { getSubjects } from "@/lib/tutors";

/** GET /api/v1/subjects — lista przedmiotów od najpopularniejszych (publiczna: wybór przy rejestracji w aplikacji). */
export async function GET() {
  const subjects = await getSubjects();
  return apiJson<SubjectItem[]>(subjects.map((s) => ({ id: s.id, name: s.name, slug: s.slug })));
}
