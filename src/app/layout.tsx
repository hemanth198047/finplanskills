import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getLang } from "@/server/lang";
import { PwaRegister } from "@/ui/pwa-register";

export const metadata: Metadata = {
  title: { default: "Hearth: your household money companion", template: "%s · Hearth" },
  description: "Track money, plan together, and make steady progress as a household. A planning and tracking tool, not financial advice.",
};
export const viewport: Viewport = { themeColor: "#1b1b4b", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang}>
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
