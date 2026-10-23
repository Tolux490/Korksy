import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getOwnTutor } from "@/lib/tutor-self";

/** Wejście do kreatora: pierwszy nieukończony krok. */
export default async function TutorOnboardingIndex() {
  const user = await requireRole(["tutor"]);
  const { progress } = await getOwnTutor(user.id);
  redirect(`/onboarding/tutor/${progress.firstIncomplete}`);
}
