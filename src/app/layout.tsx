import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { NO_FLASH_DISPLAY_SCRIPT } from "@/lib/ui/display";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });
const grotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-grotesk",
  display: "swap",
});

const SITE_URL = "https://trazzo-jade.vercel.app";
const TITLE = "TRAZZO · Del estudio a la obra";
const DESCRIPTION =
  "TRAZZO, del estudio a la obra: normativa RNE, calculadoras y metrados offline-first para arquitectura y obra en Perú.";
/** Link previews (WhatsApp, Telegram, social): built from assets/logo.png by `npm run og`. */
const PREVIEWS = [
  {
    url: SITE_URL + "/og-image.png",
    width: 1200,
    height: 630,
    type: "image/png",
    alt: "TRAZZO · Del estudio a la obra",
  },
  {
    url: SITE_URL + "/og-square.png",
    width: 512,
    height: 512,
    type: "image/png",
    alt: "Logo de TRAZZO",
  },
];

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  applicationName: "TRAZZO",
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "es_PE",
    url: SITE_URL,
    siteName: "TRAZZO",
    title: TITLE,
    description: DESCRIPTION,
    images: PREVIEWS,
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [PREVIEWS[0]],
  },
  appleWebApp: { title: "TRAZZO" },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0A0E15" },
    { media: "(prefers-color-scheme: light)", color: "#EEF2F7" },
  ],
  width: "device-width",
  initialScale: 1,
  // Lets env(safe-area-inset-*) report the notch and home bar: the header and the
  // bottom navigation pad themselves with those values (iOS standalone, notches).
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="es"
      className={`dark ${inter.variable} ${mono.variable} ${grotesk.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH_DISPLAY_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
