import { describe, expect, it } from "vitest";
import { homePathFor, safeNextPath } from "./roles";

describe("homePathFor", () => {
  it("kieruje każdą rolę do jej panelu", () => {
    expect(homePathFor("parent")).toBe("/panel");
    expect(homePathFor("adult_student")).toBe("/panel");
    expect(homePathFor("student_minor")).toBe("/panel");
    expect(homePathFor("tutor")).toBe("/tutor");
    expect(homePathFor("admin")).toBe("/admin");
  });
});

describe("safeNextPath", () => {
  it("przepuszcza ścieżki wewnętrzne", () => {
    expect(safeNextPath("/panel/lekcje/1?x=2")).toBe("/panel/lekcje/1?x=2");
  });

  it("odrzuca przekierowania na zewnątrz", () => {
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "evil", "", null, undefined, 42]) {
      expect(safeNextPath(bad)).toBeNull();
    }
  });
});
