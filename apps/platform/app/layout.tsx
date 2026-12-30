import type { Metadata } from "next";
import { Overpass, Overpass_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@ims/ui";

const overpass = Overpass({ subsets: ["latin"], variable: "--font-overpass" });
const overpassMono = Overpass_Mono({ subsets: ["latin"], variable: "--font-overpass-mono" });

export const metadata: Metadata = {
  title: "IMS Platform Operator Console",
  description: "SaaS Platform Admin Console for Tenant & Entitlement Management",
  icons: {
    icon: "/platform/logo.svg",
  },
};

export default function PlatformRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`dark ${overpass.variable} ${overpassMono.variable}`}>
      <body className="bg-background text-foreground antialiased">
        <div className="ims-platform-banner">
          Platform console · changes here affect customer tenants and are audited
        </div>
        {children}
        <Toaster theme="dark" />
      </body>
    </html>
  );
}
