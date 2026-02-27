import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Long-Term Stock Evaluator",
  description: "Quant-style long-term stock evaluation with explainable scoring",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="container">{children}</div>
      </body>
    </html>
  );
}
