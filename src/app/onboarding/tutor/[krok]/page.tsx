import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { STEPS, type StepNumber } from "@/lib/onboarding";
import { getSettings } from "@/lib/settings";
import { getOwnTutor } from "@/lib/tutor-self";
import { getSubjects } from "@/lib/tutors";
import { cn } from "@/lib/utils";
import { StepAbout } from "../steps/step-about";
import { StepAvailability } from "../steps/step-availability";
import { StepBasics } from "../steps/step-basics";
import { StepOfferings } from "../steps/step-offerings";
import { StepPublish } from "../steps/step-publish";

export const metadata: Metadata = { title: "Kreator profilu" };

export default async function OnboardingStepPage({ params }: PageProps<"/onboarding/tutor/[krok]">) {
  const { krok } = await params;
  const step = Number(krok) as StepNumber;
  if (!STEPS.some((s) => s.n === step)) notFound();

  const user = await requireRole(["tutor"]);
  const own = await getOwnTutor(user.id);
  const { progress } = own;
  const current = STEPS.find((s) => s.n === step)!;
  const doneCount = STEPS.filter((s) => progress.done[s.n]).length;

  return (
    <>
      <nav aria-label="Kroki kreatora" className="flex flex-col gap-3">
        <div className="bg-muted h-1.5 overflow-hidden rounded-full">
          <div className="bg-primary h-full transition-all" style={{ width: `${(doneCount / STEPS.length) * 100}%` }} />
        </div>
        <ol className="grid grid-cols-5 gap-1">
          {STEPS.map((s) => (
            <li key={s.n}>
              <Link
                href={`/onboarding/tutor/${s.n}`}
                aria-current={s.n === step ? "step" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-md py-1 text-center text-[11px] leading-tight",
                  s.n === step ? "text-foreground font-medium" : "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full border text-xs",
                    progress.done[s.n] && "bg-primary text-primary-foreground border-primary",
                    s.n === step && !progress.done[s.n] && "border-foreground",
                  )}
                >
                  {progress.done[s.n] ? <Check className="size-3.5" aria-label="gotowe" /> : s.n}
                </span>
                <span className="hidden sm:block">{s.title}</span>
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <div className="space-y-1">
        <p className="text-muted-foreground text-xs">
          Krok {step} z {STEPS.length}
        </p>
        <h1 className="text-[1.75rem] leading-tight sm:text-3xl">{current.title}</h1>
      </div>

      {step === 1 && <StepBasics own={own} />}
      {step === 2 && <StepOfferings own={own} subjects={await getSubjects()} />}
      {step === 3 && <StepAbout own={own} />}
      {step === 4 && <StepAvailability own={own} />}
      {step === 5 && <StepPublish own={own} onlinePayments={(await getSettings()).online_payments} />}
    </>
  );
}
