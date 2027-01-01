import type { Metadata } from "next";
import "./globals.css";
import { OmniSocialProvider } from "@/lib/store";
import { SidebarShell } from "@/components/SidebarShell";

export const metadata: Metadata = {
  title: "OmniSocial AI — Unified Social Media Dashboard",
  description: "Single dashboard for X, YouTube, Instagram, Snapchat, and Facebook powered by JARVIS Core.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-navy-950 text-slate-100 antialiased">
        <OmniSocialProvider>
          <SidebarShell>{children}</SidebarShell>
        </OmniSocialProvider>
      </body>
    </html>
  );
}
