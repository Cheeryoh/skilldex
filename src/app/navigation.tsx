"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Industry demos", icon: "catalog" },
  { href: "/library", label: "Skill library", icon: "references" },
  { href: "/curriculum", label: "Curriculum review", icon: "catalog" },
  { href: "/governance", label: "Governance", icon: "sources" },
  { href: "/how-it-works", label: "How it works", icon: "sources" },
  { href: "/taxonomy", label: "Public taxonomies", icon: "references" },
  { href: "/sources", label: "Data sources", icon: "sources" },
] as const;

export function Navigation() {
  const pathname = usePathname();
  return (
    <nav className="main-nav" aria-label="Main">
      {links.map(({ href, label, icon }) => {
        const active = pathname === href;
        return (
          <Link href={href} key={href} aria-current={active ? "page" : undefined}>
            <span className={`nav-icon nav-${icon}`} aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
