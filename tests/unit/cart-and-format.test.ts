import { describe, expect, it } from "vitest";
import { cartReducer, displayUnitPrice, EMPTY_CART, lineKey, parseStoredCart } from "@/features/cart/cart-model";
import { escapeCsvCell, toCsv } from "@/features/analytics/csv";
import { formatEur, parseEuroToCents } from "@/lib/money";
import { isOpenAt, parisServiceDate, serviceDateKey } from "@/lib/time";
import { product, icedMatcha } from "../helpers/fixtures";

describe("cart", () => {
  it("merges identical configurations regardless of option order", () => {
    const a = { productSlug: "latte", options: { syrup: ["syrup"], "plant-milk": ["plant-milk"] }, quantity: 1 };
    const b = { productSlug: "latte", options: { "plant-milk": ["plant-milk"], syrup: ["syrup"] }, quantity: 2 };
    let s = cartReducer(EMPTY_CART, { type: "add", line: a }, 1);
    s = cartReducer(s, { type: "add", line: b }, 2);
    expect(s.lines).toHaveLength(1);
    expect(s.lines[0]?.quantity).toBe(3);
    expect(lineKey(a)).toBe(lineKey(b));
  });

  it("increments, decrements, removes and clears", () => {
    let s = cartReducer(EMPTY_CART, { type: "add", line: { productSlug: "latte", quantity: 1 } }, 1);
    const id = s.lines[0]!.id;
    s = cartReducer(s, { type: "setQuantity", id, quantity: 4 }, 2);
    expect(s.lines[0]?.quantity).toBe(4);
    s = cartReducer(s, { type: "setQuantity", id, quantity: 0 }, 3);
    expect(s.lines).toHaveLength(0);
    s = cartReducer(s, { type: "add", line: { productSlug: "latte", quantity: 99 } }, 4);
    expect(s.lines[0]?.quantity).toBe(20);
    expect(cartReducer(s, { type: "clear" }, 5).lines).toEqual([]);
  });

  it("edits a line's customization and merges into an existing identical line", () => {
    let s = cartReducer(EMPTY_CART, { type: "add", line: { productSlug: "latte", quantity: 1 } }, 1);
    s = cartReducer(s, { type: "add", line: { productSlug: "latte", options: { syrup: ["syrup"] }, quantity: 1 } }, 2);
    const plain = s.lines[0]!.id;
    s = cartReducer(s, { type: "replace", id: plain, line: { productSlug: "latte", options: { syrup: ["syrup"] }, quantity: 1 } }, 3);
    expect(s.lines).toHaveLength(1);
    expect(s.lines[0]?.quantity).toBe(2);
  });

  it("survives corrupt storage", () => {
    expect(parseStoredCart("{not json")).toEqual(EMPTY_CART);
    expect(parseStoredCart(JSON.stringify({ version: 2, lines: [] }))).toEqual(EMPTY_CART);
    expect(parseStoredCart(JSON.stringify({ version: 1, lines: [{ productSlug: "latte", quantity: -2 }] })).lines).toEqual([]);
  });

  it("computes display prices and flags lines that can no longer be ordered", () => {
    expect(displayUnitPrice(product(), { productSlug: "latte", quantity: 1, options: { syrup: ["syrup"] } })).toBe(525);
    expect(displayUnitPrice(icedMatcha(), { productSlug: "iced-matcha", variantKey: "mangue", quantity: 1 })).toBeNull();
    expect(displayUnitPrice(product({ isAvailable: false }), { productSlug: "latte", quantity: 1 })).toBeNull();
  });
});

describe("money", () => {
  it("formats EUR in French and English", () => {
    expect(formatEur(450, "fr").replace(/\s/g, " ")).toBe("4,50 €");
    expect(formatEur(450, "en")).toBe("€4.50");
  });
  it("parses euro input strictly into cents", () => {
    expect(parseEuroToCents("4,50")).toBe(450);
    expect(parseEuroToCents("4.5")).toBe(450);
    expect(parseEuroToCents("12")).toBe(1200);
    expect(parseEuroToCents("4,505")).toBeNull();
    expect(parseEuroToCents("-1")).toBeNull();
    expect(parseEuroToCents("abc")).toBeNull();
  });
});

describe("csv export", () => {
  it("neutralises spreadsheet formulas", () => {
    expect(escapeCsvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(escapeCsvCell("+33")).toBe("'+33");
    expect(escapeCsvCell("@SUM")).toBe("'@SUM");
    expect(escapeCsvCell(-12)).toBe("-12");
  });
  it("quotes separators and adds a BOM", () => {
    expect(toCsv(["a", "b"], [["x,y", 1]])).toBe("﻿a,b\r\n\"x,y\",1\r\n");
  });
});

describe("Europe/Paris time", () => {
  const hours = [
    { weekday: 3, opensAt: "08:00", closesAt: "15:30" }, // Wednesday kitchen
  ];
  it("uses the Paris calendar day, not UTC", () => {
    // 23:30 UTC on 9 Dec = 00:30 on 10 Dec in Paris (UTC+1)
    expect(serviceDateKey(new Date("2026-12-09T23:30:00Z"))).toBe("2026-12-10");
    expect(parisServiceDate(new Date("2026-07-01T22:30:00Z")).toISOString()).toBe("2026-07-02T00:00:00.000Z"); // UTC+2 in summer
  });
  it("checks opening windows in Paris local time", () => {
    expect(isOpenAt(hours, new Date("2026-12-09T07:00:00Z"))).toBe(true); // 08:00 Paris
    expect(isOpenAt(hours, new Date("2026-12-09T06:59:00Z"))).toBe(false);
    expect(isOpenAt(hours, new Date("2026-12-09T14:30:00Z"))).toBe(false); // 15:30 closing is exclusive
    expect(isOpenAt(hours, new Date("2026-12-10T09:00:00Z"))).toBe(false); // Thursday not listed
  });
});
