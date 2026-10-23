import type { Metadata } from "next";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Zmiana hasła" };

export default function ChangePasswordPage() {
  return (
    <div className="flex max-w-sm flex-col gap-6">
      <h1 className="text-2xl font-semibold">Zmiana hasła</h1>
      <PasswordForm />
    </div>
  );
}
