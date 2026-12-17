import type { Metadata, Viewport } from "next";
import { Jost, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { PwaRegister } from "@/components/pwa-register";

// Tipografía del sitio de AG Constructora.
const brandSans = Jost({
  variable: "--font-brand",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: '#6F7508',
};

export const metadata: Metadata = {
  title: "AG Constructora · Agentes IA de WhatsApp",
  description: "Bandeja de WhatsApp de AG Constructora con agentes IA que atienden a los interesados en sus proyectos.",
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/favicon.png?v=2',
    apple: '/favicon.png?v=2',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'AG Constructora',
  },
};

export default async function RootLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<any>;
}>) {
  const { lang } = await params;
  return (
    <html lang={lang || 'es'}>
      <body
        className={`${brandSans.variable} ${geistMono.variable} antialiased`}
      >
        <PwaRegister />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
