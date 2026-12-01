import type { Metadata, Viewport } from "next";
import { Fragment_Mono, Host_Grotesk } from "next/font/google";
import { headers } from "next/headers";
import { ThemeProvider } from "next-themes";

import "./globals.css";

// Uma família só para a interface e os números (algarismos tabulares via CSS).
const host = Host_Grotesk({
  variable: "--font-host",
  subsets: ["latin"],
});

// Mono só para códigos e comandos (endereço do MCP, terminal).
const fragment = Fragment_Mono({
  variable: "--font-fragment",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: {
    default: "Financeiro",
    template: "%s · Financeiro",
  },
  description: "Rastreia a realidade e prevê o caixa.",
  appleWebApp: { capable: true, title: "Financeiro", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0d0d" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // CSP nonce from src/proxy.ts: the theme script runs before hydration.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html
      lang="pt-BR"
      className={`${host.variable} ${fragment.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
          nonce={nonce}
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
