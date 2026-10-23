import { describe, expect, it } from "vitest";
import { lessonsCount, plural } from "./plural";

describe("plural", () => {
  it("1 / 2–4 / 5+ z wyjątkiem 12–14", () => {
    const f = (n: number) => plural(n, "lekcja", "lekcje", "lekcji");
    expect([0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 102, 112].map(f)).toEqual([
      "lekcji", "lekcja", "lekcje", "lekcje", "lekcji", "lekcji", "lekcji", "lekcji", "lekcji", "lekcje", "lekcji", "lekcje", "lekcji",
    ]);
  });
  it("lessonsCount", () => {
    expect([1, 3, 8].map(lessonsCount)).toEqual(["1 lekcja", "3 lekcje", "8 lekcji"]);
  });
});
