import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Inter, Vazirmatn } from "next/font/google";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { I18nProvider } from "@/components/providers/I18nProvider";
import { directionOf, normalizeLocale } from "@/i18n";
import { LOCALE_COOKIE, SITE_URL } from "@/lib/constants";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  variable: "--font-vazirmatn",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "DENTORA — The Digital World of Dentistry",
    template: "%s — DENTORA",
  },
  description:
    "DENTORA is a premium digital dentistry platform for dental students, dentists, specialists and educators in Iraq and the Kurdistan Region.",
  applicationName: "DENTORA",
  icons: {
    icon: "/icon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const store = await cookies();
  const locale = normalizeLocale(store.get(LOCALE_COOKIE)?.value);
  const dir = directionOf(locale);

  return (
    <html lang={locale} dir={dir} className={`${inter.variable} ${vazirmatn.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh bg-paper text-ink antialiased">
        <I18nProvider initialLocale={locale}>
          <AuthProvider>{children}</AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
