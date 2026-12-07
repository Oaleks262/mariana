import type { Metadata } from "next";
import "./store.css";

export const metadata: Metadata = {
  title: "Vovkun Gypsum Studio",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="uk"><body>{children}</body></html>;
}
