import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Performance Hub",
  description:
    "Rencana latihan lari berbasis periodisasi: beban latihan, ACWR, rule engine, dan AI coach.",
  applicationName: "Performance Hub",
};

export const viewport: Viewport = {
  themeColor: "#0b0f14",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-bg text-text antialiased">
        <noscript>
          <div
            style={{
              margin: "0 auto",
              maxWidth: "46rem",
              padding: "48px 20px",
              fontFamily: "system-ui, sans-serif",
              lineHeight: 1.6,
            }}
          >
            <h1 style={{ fontSize: "1.25rem", fontWeight: 700 }}>
              Performance Hub
            </h1>
            <p>
              Aplikasi ini membutuhkan JavaScript. Aktifkan JavaScript di
              browser, lalu muat ulang halaman ini.
            </p>
          </div>
        </noscript>
        {children}
      </body>
    </html>
  );
}
