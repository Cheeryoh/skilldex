import type { Metadata } from "next";
import Link from "next/link";
import { Navigation } from "./navigation";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "SkillDex", template: "%s | SkillDex" },
  description: "Explore occupations and maintain evidence-backed role standards.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">Skip to content</a>
        <div className="application">
          <aside className="sidebar">
            <Link className="brand" href="/" aria-label="SkillDex home">
              <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
              <span>SkillDex</span>
            </Link>
            <Navigation />
            <div className="sidebar-footer">
              <span className="status-dot" aria-hidden="true" />
              <span>Local demo workspace</span>
            </div>
          </aside>
          <div className="workspace">
            <header className="topbar">
              <span>Workforce standards</span>
              <span className="environment"><span className="status-dot" aria-hidden="true" /> Demo data</span>
            </header>
            <main id="main-content" className="main-content" tabIndex={-1}>{children}</main>
          </div>
        </div>
      </body>
    </html>
  );
}
