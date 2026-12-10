import { describe, expect, it } from "vitest";
import { looksLikeIdentifier } from "@/lib/companion/answers";

describe("privacy guard: bare Dutch postcodes", () => {
  it.each(["2613ZG", "2613zg", "2613 ZG", "Ik woon in 2613ZG Delft", "mijn postcode 2613 zg", "2613 ZG 12"])(
    "refuses %s",
    (text) => expect(looksLikeIdentifier(text)).toBe(true),
  );
  it.each(["2026 en", "Wat betekent dit in 2026?", "in 2026 en 2027", "€ 32.000", "1 juli 2027", "artikel 3:46", "18 jaar", "1.250.000 euro", "Wat is gezag?"])(
    "does not refuse %s",
    (text) => expect(looksLikeIdentifier(text)).toBe(false),
  );
});
