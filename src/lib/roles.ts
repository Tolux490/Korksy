export const USER_ROLES = ["parent", "adult_student", "student_minor", "tutor", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Role, które można wybrać przy samodzielnej rejestracji. */
export const SIGNUP_ROLES = ["parent", "adult_student", "tutor"] as const;
export type SignupRole = (typeof SIGNUP_ROLES)[number];

export const PAYER_ROLES = ["parent", "adult_student"] as const satisfies readonly UserRole[];
export const STUDENT_AREA_ROLES = ["parent", "adult_student", "student_minor"] as const satisfies readonly UserRole[];

export const ROLE_LABELS: Record<UserRole, string> = {
  parent: "Rodzic",
  adult_student: "Uczeń (18+)",
  student_minor: "Uczeń",
  tutor: "Korepetytor",
  admin: "Administrator",
};

export function homePathFor(role: UserRole): string {
  switch (role) {
    case "tutor":
      return "/tutor";
    case "admin":
      return "/admin";
    default:
      return "/panel";
  }
}

/**
 * Bezpieczny cel przekierowania po logowaniu: tylko ścieżki w obrębie aplikacji.
 * Odrzuca "//evil.com", "/\evil.com" i pełne adresy (open redirect).
 */
export function safeNextPath(next: unknown): string | null {
  if (typeof next !== "string" || !next.startsWith("/")) return null;
  if (next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}
