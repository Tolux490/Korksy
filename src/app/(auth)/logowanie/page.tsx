import type { Metadata } from "next";
import Link from "next/link";
import { enabledAuthProviders } from "@/lib/auth-providers";
import { BRAND_NAME } from "@/lib/brand";
import { safeNextPath } from "@/lib/roles";
import { LoginForms } from "./login-forms";

export const metadata: Metadata = { title: "Logowanie" };

const ERRORS: Record<string, string> = {
  link: "Link do logowania wygasł albo został już użyty. Spróbuj jeszcze raz.",
  google: "Nie udało się zalogować przez Google. Spróbuj jeszcze raz.",
};

export default async function LoginPage({ searchParams }: PageProps<"/logowanie">) {
  const params = await searchParams;
  const next = safeNextPath(params.next) ?? "";
  const error = typeof params.error === "string" ? ERRORS[params.error] : undefined;
  const providers = await enabledAuthProviders();

  return (
    <>
      <div className="space-y-1">
        <h1 className="text-4xl leading-tight">Zaloguj się</h1>
        <p className="text-muted-foreground text-sm">
          Nie masz konta?{" "}
          <Link href="/rejestracja" className="text-foreground underline underline-offset-4">
            Zarejestruj się
          </Link>
        </p>
      </div>
      {params.potwierdzono === "1" && (
        <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
          E-mail potwierdzony. Zaloguj się tutaj albo w aplikacji {BRAND_NAME}.
        </p>
      )}
      <LoginForms next={next} initialError={error} google={providers.google} />
    </>
  );
}
