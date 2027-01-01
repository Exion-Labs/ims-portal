import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppQueryProvider } from "@/lib/entitlements";
import { MaintenanceProvider } from "@/lib/maintenance";
import { ThemedToaster } from "@/components/themed-toaster";
import { DEFAULT_THEME, THEME_INIT_SCRIPT } from "@/lib/constants/themes";
import { themeFontVariables } from "@/lib/theme-fonts";

export const metadata: Metadata = {
  title: "IMS — Multi-Tenant Inventory Management",
  description: "Enterprise multi-tenant inventory, warehouse, purchasing, and manufacturing platform",
  icons: {
    icon: "/logo.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // The script in <head> may change data-theme and class before React hydrates.
    <html
      lang="en"
      data-theme={DEFAULT_THEME}
      className={themeFontVariables}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <AppQueryProvider>
          <MaintenanceProvider>{children}</MaintenanceProvider>
          <ThemedToaster />
        </AppQueryProvider>
      </body>
    </html>
  );
}
