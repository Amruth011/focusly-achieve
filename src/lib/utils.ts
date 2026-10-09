import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Users sometimes type a word ("Rup", "Rs", "INR") instead of a symbol.
// Map the common spellings to the real symbol so amounts never read "Rup 500".
const CURRENCY_ALIASES: Record<string, string> = {
  rup: "₹", rupee: "₹", rupees: "₹", rs: "₹", inr: "₹", rp: "₹",
  usd: "$", dollar: "$", dollars: "$",
  eur: "€", euro: "€", euros: "€",
  gbp: "£", pound: "£", pounds: "£",
  jpy: "¥", yen: "¥",
  pkr: "₨", bdt: "৳", php: "₱", idr: "Rp", myr: "RM", thb: "฿",
  rub: "₽", zar: "R", try: "₺", brl: "R$", cad: "C$", aud: "A$",
  sgd: "S$", ils: "₪", ngn: "₦", vnd: "₫", pln: "zł", sek: "kr",
  nok: "kr", dkk: "kr", chf: "Fr", kes: "KSh", sar: "﷼", aed: "AED",
  mxn: "$", ars: "$", cop: "$", clp: "$",
};


export function normalizeCurrency(raw?: string | null): string {
  const value = (raw ?? "").trim();
  if (!value) return "₹";
  const key = value.toLowerCase().replace(/\s+/g, "").replace(/[.]/g, "");
  if (CURRENCY_ALIASES[key]) return CURRENCY_ALIASES[key];
  return value.length <= 3 ? value : "₹";
}

