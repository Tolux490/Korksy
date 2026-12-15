import type { Metadata, Viewport } from "next";
import { Funnel_Display, Funnel_Sans, Geist_Mono } from "next/font/google";
import "./globals.css";
import { BRAND_NAME } from "@/lib/brand";

// Funnel Sans (tekst) i Funnel Display (nagłówki): jedna rodzina, nowoczesna groteska; nagłówki w średniej grubości
const bodySans = Funnel_Sans({
  variable: "--font-sans",
  subsets: ["latin", "latin-ext"],
});

const display = Funnel_Display({
  variable: "--font-display",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: { default: `${BRAND_NAME}: korepetycje z wolnymi terminami`, template: `%s · ${BRAND_NAME}` },
  description: "Znajdź sprawdzonego korepetytora, zobacz wolne terminy i zarezerwuj lekcję w minutę. Przypomnienia działają same.",
  applicationName: BRAND_NAME,
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  // iPhone: "Do ekranu początkowego" otwiera aplikację bez paska Safari
  appleWebApp: { capable: true, title: BRAND_NAME, statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // treść pod wcięciem ekranu obsługują paddingi env(safe-area-inset-*)
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf9f5" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pl" className={`${bodySans.variable} ${display.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="bg-background text-foreground min-h-full font-sans">{children}</body>
    </html>
  );
}
