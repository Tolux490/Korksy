import type { Metadata } from "next";
import Link from "next/link";
import { SIGNUP_ROLES, type SignupRole } from "@/lib/roles";
import { getSubjects } from "@/lib/tutors";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Rejestracja" };

export default async function SignUpPage({ searchParams }: PageProps<"/rejestracja">) {
  const { rola, next } = await searchParams;
  const initialRole = SIGNUP_ROLES.includes(rola as SignupRole) ? (rola as SignupRole) : "parent";

  return (
    <>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Załóż konto</h1>
        <p className="text-muted-foreground text-sm">
          Masz już konto?{" "}
          <Link href={typeof next === "string" ? `/logowanie?next=${encodeURIComponent(next)}` : "/logowanie"} className="text-foreground underline underline-offset-4">
            Zaloguj się
          </Link>
        </p>
      </div>
      <SignUpForm subjects={(await getSubjects()).map((s) => ({ slug: s.slug, name: s.name }))} initialRole={initialRole} next={typeof next === "string" ? next : undefined} />
    </>
  );
}
