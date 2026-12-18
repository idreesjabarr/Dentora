import { ar } from "./ar";
import { en, type Dictionary } from "./en";
import { ku } from "./ku";

export type Locale = "ku" | "ar" | "en";
export const LOCALES: readonly Locale[] = ["ku", "ar", "en"] as const;
export const DEFAULT_LOCALE: Locale = "ku";

export const dictionaries: Record<Locale, Dictionary> = { ku, ar, en };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

export function normalizeLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export function directionOf(locale: Locale): "rtl" | "ltr" {
  return locale === "en" ? "ltr" : "rtl";
}

export function localeLabel(locale: Locale): string {
  return dictionaries[locale].languages[locale];
}

export type { Dictionary };
