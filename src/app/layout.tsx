import type { Metadata, Viewport } from "next";
import { Roboto, Roboto_Mono } from "next/font/google";
import { FeedbackHost } from "@/components/feedback";
import "./globals.css";

const roboto = Roboto({ variable: "--font-roboto", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const robotoMono = Roboto_Mono({ variable: "--font-roboto-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Convoy", template: "%s · Convoy" },
  description: "Vehicle and passenger movements",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Convoy", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#009edb" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${roboto.variable} ${robotoMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {children}
        <FeedbackHost />
      </body>
    </html>
  );
}
