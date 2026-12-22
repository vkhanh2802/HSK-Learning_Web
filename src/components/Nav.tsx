"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLang } from "./LangProvider";

type NavLink = { href: string; label: [vi: string, en: string] };
type NavItem = NavLink | { label: [vi: string, en: string]; children: NavLink[] };

const levels = [1, 2, 3, 4];
const hsk = (n: number): NavLink => ({ href: `/mock-test/${n}`, label: [`HSK${n}`, `HSK${n}`] });

const items: NavItem[] = [
  { href: "/", label: ["Trang chủ", "Home"] },
  {
    label: ["Học", "Learn"],
    children: [
      ...levels.map((n): NavLink => ({ href: `/learn/${n}`, label: [`HSK${n}`, `HSK${n}`] })),
      { href: "/pinyin", label: ["Bảng pinyin", "Pinyin chart"] },
      { href: "/tones", label: ["Thanh điệu", "Tones"] },
      { href: "/write", label: ["Tập viết", "Writing practice"] },
      { href: "/radicals", label: ["Bộ thủ", "Radicals"] },
      { href: "/offline", label: ["Ôn offline", "Offline review"] },
    ],
  },
  { href: "/review", label: ["Ôn tập", "Review"] },
  {
    label: ["Kỹ năng", "Skills"],
    children: [
      { href: "/listening", label: ["Nghe", "Listening"] },
      { href: "/speaking", label: ["Nói", "Speaking"] },
      { href: "/reading", label: ["Đọc", "Reading"] },
      { href: "/writing", label: ["Viết", "Writing"] },
      { href: "/mistakes", label: ["Sổ câu sai", "Mistakes"] },
    ],
  },
  { href: "/grammar", label: ["Ngữ pháp", "Grammar"] },
  { label: ["Thi thử", "Mock tests"], children: levels.map(hsk) },
  { href: "/stats", label: ["Thống kê", "Stats"] },
];

const section = (href: string) => href.split("/")[1];

/** `children`: các nút (ngôn ngữ, sáng/tối, đăng xuất) hiện cuối menu trên màn hình hẹp. */
export default function Nav({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Nhớ trang lúc mở menu: chuyển trang thì menu tự đóng.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const i = useLang() === "en" ? 1 : 0;
  const navRef = useRef<HTMLElement>(null);
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : section(pathname) === section(href);

  useEffect(() => {
    const closeAll = () => {
      navRef.current?.querySelectorAll<HTMLDetailsElement>("details[open]").forEach((d) => {
        d.open = false;
      });
      setOpenAt(null);
    };
    const onPointer = (e: PointerEvent) => {
      if (!navRef.current?.contains(e.target as Node)) closeAll();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAll();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const closeOthers = (current: HTMLDetailsElement) => {
    if (!current.open) return;
    navRef.current?.querySelectorAll<HTMLDetailsElement>("details[open]").forEach((d) => {
      if (d !== current) d.open = false;
    });
  };

  const linkClass = (active: boolean) =>
    `motion-nav-link cir-tabs__t ${active ? "is-active" : ""}`;

  return (
    <nav ref={navRef} aria-label={i ? "Main navigation" : "Điều hướng chính"}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="nav-panel"
        onClick={() => setOpenAt(open ? null : pathname)}
        className="nav-toggle glass"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d={open ? "M6 6l12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h16"} />
        </svg>
        {i ? "Menu" : "Danh mục"}
      </button>
      <div id="nav-panel" className="nav-panel" data-open={open}>
      <ul className="cir-tabs">
        {items.map((item) =>
          "href" in item ? (
            <li key={item.label[0]}>
              <Link
                href={item.href}
                aria-current={pathname === item.href ? "page" : undefined}
                data-active={isActive(item.href)}
                className={linkClass(isActive(item.href))}
              >
                {item.label[i]}
              </Link>
            </li>
          ) : (
            <li key={item.label[0]}>
              {/* key theo pathname để menu tự đóng sau khi chuyển trang */}
              <details
                key={pathname}
                className="motion-nav-details relative"
                onToggle={(e) => closeOthers(e.currentTarget)}
              >
                <summary
                  data-active={item.children.some((c) => isActive(c.href))}
                  className={`${linkClass(item.children.some((c) => isActive(c.href)))} cursor-pointer list-none`}
                >
                  {item.label[i]}
                  <svg aria-hidden="true" className="motion-nav-chevron" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m3 4.5 3 3 3-3" />
                  </svg>
                </summary>
                <ul className="motion-nav-menu absolute left-0 z-10 mt-1 min-w-40 rounded-xl border border-border bg-background p-1 shadow-lg">
                  {item.children.map((c) => (
                    <li key={c.href}>
                      <Link
                        href={c.href}
                        aria-current={pathname === c.href ? "page" : undefined}
                        data-active={pathname === c.href}
                        className={linkClass(pathname === c.href)}
                      >
                        {c.label[i]}
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ),
        )}
      </ul>
      <div className="nav-extras">{children}</div>
      </div>
    </nav>
  );
}
