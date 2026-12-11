import type { Metadata, Viewport } from "next";
import { Roboto, Roboto_Mono } from "next/font/google";
import { FeedbackHost } from "@/components/feedback";
import { THEME_SCRIPT } from "@/lib/theme";
import { ThemeSync } from "@/components/ThemeToggle";
import "./globals.css";

const roboto = Roboto({ variable: "--font-roboto", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const robotoMono = Roboto_Mono({ variable: "--font-roboto-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Convoy", template: "%s · Convoy" },
  description: "Vehicle and passenger movements",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Convoy", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#009edb" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1117" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the theme script sets data-theme before React loads.
    <html lang="en" className={`${roboto.variable} ${robotoMono.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        {children}
        <FeedbackHost />
        <ThemeSync />
      </body>
    </html>
  );
}
