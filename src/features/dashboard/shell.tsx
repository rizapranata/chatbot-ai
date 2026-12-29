"use client";
import { canManageResearch } from "@/features/auth/capabilities";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { NavIcon } from "./nav-icon";
import type { Identity } from "@/server/auth/identity";
import { roleHome } from "@/features/auth/contracts";
import { SessionControls } from "@/features/auth/session-controls";

export function DashboardShell({
  identity,
  development,
  children,
  classLabel,
}: {
  identity: Identity;
  development: boolean;
  children: React.ReactNode;
  classLabel?: string;
}) {
  const pathname = usePathname();
  const [mobileMenu, setMobileMenu] = useState({ pathname, open: false });
  const menuToggle = useRef<HTMLButtonElement>(null);
  const menuOpen = mobileMenu.pathname === pathname && mobileMenu.open;
  function closeMenu() {
    setMobileMenu({ pathname, open: false });
  }
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 801px)");
    const resetMenu = () => setMobileMenu({ pathname, open: false });
    desktop.addEventListener("change", resetMenu);
    window.addEventListener("popstate", resetMenu);
    return () => {
      desktop.removeEventListener("change", resetMenu);
      window.removeEventListener("popstate", resetMenu);
    };
  }, [pathname]);
  const researcherSection = (
    {
      "/peneliti/hasil": "participants",
      "/peneliti/pantau": "classes",
      "/peneliti/jadwal": "execution",
      "/peneliti/peserta": "participants",
      "/peneliti/sesi": "classes",
      "/peneliti/status-bahan": "resources",
      "/peneliti/pelaksanaan": "execution",
    } as Record<string, string>
  )[pathname ?? ""];
  const section =
    (pathname === "/admin/akun-guru" ? "teacher-accounts" : pathname === "/admin/akun-siswa" ? "student-accounts" : undefined) ?? researcherSection ??
    (pathname === "/siswa/riwayat"
      ? "history"
      : pathname === "/peneliti/kegiatan"
        ? "activities"
        : /\/(peneliti|guru)\/kelas(?:\/|$)/.test(pathname ?? "")
          ? "classes"
          : pathname === "/guru/hasil"
            ? "results"
            : pathname?.endsWith("/konfigurasi")
              ? "configuration"
              : pathname === "/peneliti/materi"
                ? "materials"
                : pathname === "/siswa/tes"
                  ? "assessment"
                  : pathname === "/siswa/belajar"
                    ? "learning"
                    : "home");
  const student = identity.role === "STUDENT";
  const roleName = student
    ? "siswa"
    : identity.role === "TEACHER"
      ? "guru"
      : identity.role === "ADMIN" ? "admin" : "peneliti";
  const configurationLabel =
    identity.role === "TEACHER"
      ? "Kegiatan & Kesiapan"
      : "Konfigurasi & kesiapan";
  const initials = identity.username.slice(0, 2).toUpperCase();
  return (
    <div className="dashboard">
      <a className="skip-link" href="#dashboard-main">
        Lewati navigasi ke konten
      </a>
      <aside
        className="dash-sidebar"
        onKeyDown={(event) => {
          if (event.key === "Escape" && menuOpen) {
            closeMenu();
            menuToggle.current?.focus();
          }
        }}
      >
        <div className="dash-sidebar-header">
          <Link
            href={roleHome[identity.role]}
            onClick={closeMenu}
            className="dash-logo"
            aria-label="FluBot — beranda"
          >
            <span className="brand-drop" aria-hidden="true" />
            <span>
              FluBot<small>RUANG BELAJAR FLUIDA</small>
            </span>
          </Link>
          <button
            ref={menuToggle}
            type="button"
            className="dash-menu-toggle"
            aria-label={menuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            aria-expanded={menuOpen}
            aria-controls="dashboard-navigation"
            onClick={() => setMobileMenu({ pathname, open: !menuOpen })}
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path
                d={
                  menuOpen ? "M6 6l12 12M6 18L18 6" : "M4 6h16M4 12h16M4 18h16"
                }
              />
            </svg>
          </button>
        </div>
        <div
          id="dashboard-navigation"
          className={`dash-navigation${menuOpen ? " is-open" : ""}`}
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a") && menuOpen) {
              closeMenu();
              menuToggle.current?.focus();
            }
          }}
        >
          <nav aria-label="Navigasi utama">
            <p className="nav-label">Ruang {roleName}</p>
            {identity.role === "ADMIN" && (
              <><Link href="/admin" className={section === "home" ? "nav-current" : undefined} aria-current={section === "home" ? "page" : undefined}>
                <NavIcon name="home" />Beranda Admin
              </Link>
              {([ ["/admin/akun-guru", "teacher-accounts", "Akun guru"], ["/admin/akun-siswa", "student-accounts", "Akun siswa"] ] as const).map(([href, key, label]) => <Link key={href} href={href} className={section === key ? "nav-current" : undefined} aria-current={section === key ? "page" : undefined}><NavIcon name="classes" />{label}</Link>)}
              </>
            )}
            {canManageResearch(identity.role) ? (
              <>
                {(
                  [
                    [
                      "/peneliti/kelas",
                      "classes",
                      "classes",
                      "Kelas & peserta",
                    ],
                    ["/peneliti/jadwal", "execution", "activities", "Jadwal"],
                    ["/peneliti/materi", "materials", "learning", "Bahan pembelajaran"],
                    ["/peneliti/konfigurasi", "configuration", "configuration", "Konfigurasi & kesiapan"],
                    ["/peneliti/status-bahan", "resources", "configuration", "Status bahan"],
                    [
                      "/peneliti/hasil",
                      "participants",
                      "results",
                      "Hasil & ekspor",
                    ],
                  ] as const
                ).filter(([, key]) => identity.role === "ADMIN" || !["materials", "configuration", "resources"].includes(key)).map(([href, key, icon, label]) => (
                  <Link
                    key={href}
                    href={href}
                    className={section === key ? "nav-current" : undefined}
                    aria-current={section === key ? "page" : undefined}
                  >
                    <NavIcon name={icon} />
                    {label}
                  </Link>
                ))}
              </>
            ) : (
              <>
                {!student && (
                  <Link
                    href={`${roleHome[identity.role]}/kelas`}
                    className={
                      section === "classes" ? "nav-current" : undefined
                    }
                    aria-current={section === "classes" ? "page" : undefined}
                  >
                    <NavIcon name="classes" />
                    Kelas Anda
                  </Link>
                )}
                <Link
                  className={section === "home" ? "nav-current" : undefined}
                  href={roleHome[identity.role]}
                  aria-current={section === "home" ? "page" : undefined}
                >
                  <NavIcon name={student ? "home" : "overview"} />
                  {student ? "Beranda" : "Ringkasan"}
                </Link>
                {student ? (
                  <>
                    <Link
                      href="/siswa/tes"
                      className={
                        section === "assessment" ? "nav-current" : undefined
                      }
                      aria-current={
                        section === "assessment" ? "page" : undefined
                      }
                    >
                      <NavIcon name="assessment" />
                      Diagnosis & tes
                    </Link>
                    <Link
                      href="/siswa/belajar"
                      className={
                        section === "learning" ? "nav-current" : undefined
                      }
                      aria-current={section === "learning" ? "page" : undefined}
                    >
                      <NavIcon name="learning" />
                      Ruang belajar
                    </Link>
                    <Link href="/siswa/tes">
                      <NavIcon name="posttest" />
                      Posttest
                    </Link>
                    <Link
                      href="/siswa/riwayat"
                      className={
                        section === "history" ? "nav-current" : undefined
                      }
                      aria-current={section === "history" ? "page" : undefined}
                    >
                      <NavIcon name="history" />
                      Riwayat belajar
                    </Link>
                  </>
                ) : identity.role === "TEACHER" ? (
                  <>
                    <Link
                      href="/guru/konfigurasi"
                      className={
                        section === "configuration" ? "nav-current" : undefined
                      }
                      aria-current={
                        section === "configuration" ? "page" : undefined
                      }
                    >
                      <NavIcon name="configuration" />
                      {configurationLabel}
                    </Link>
                    <Link
                      href="/guru/hasil"
                      className={
                        section === "results" ? "nav-current" : undefined
                      }
                      aria-current={section === "results" ? "page" : undefined}
                    >
                      <NavIcon name="results" />
                      Hasil &amp; Peserta
                    </Link>
                  </>
                ) : null}
              </>
            )}
          </nav>
          <div className="dash-sidefoot">
            <p className="dash-tagline">
              Belajar dari alasan,
              <br />
              bukan sekadar jawaban.
            </p>
            <div className="dash-profile">
              <span className="dash-avatar" aria-hidden="true">
                {initials}
              </span>
              <div>
                <strong>{identity.username}</strong>
                <small>{classLabel || `Akun ${roleName}`}</small>
              </div>
            </div>
            <SessionControls expiresAt={identity.expiresAt} />
            {development && (
              <p className="development-label">
                DEVELOPMENT · bukan data penelitian
              </p>
            )}
          </div>
        </div>
      </aside>
      <div className="dash-workspace">
        <header className="dash-topbar">
          <span>
            {student ? "Perjalanan belajar" : "Pemantauan kelas"} /{" "}
            <strong>
              {section === "teacher-accounts" ? "Akun guru" : section === "student-accounts" ? "Akun siswa" : section === "participants"
                ? "Hasil & ekspor"
                : section === "sessions"
                  ? "Pantau pembelajaran"
                  : section === "resources"
                    ? "Status bahan"
                    : section === "execution"
                      ? "Jadwal"
                      : section === "history"
                        ? "Riwayat belajar"
                        : section === "activities"
                          ? "Kelola Kegiatan"
                          : section === "classes"
                            ? canManageResearch(identity.role)
                              ? "Kelas & peserta"
                              : "Kelas Anda"
                            : section === "results"
                              ? "Hasil & Peserta"
                              : section === "configuration"
                                ? configurationLabel
                                : section === "materials"
                                  ? "Kelola Materi"
                                  : section === "assessment"
                                    ? "Diagnosis & tes"
                                    : section === "learning"
                                      ? "Ruang belajar"
                                      : student
                                        ? "Beranda"
                                        : "Ringkasan"}
            </strong>
          </span>
          <div className="topbar-account">
            <span className="dash-badge gray">
              {classLabel || `Ruang ${roleName}`}
            </span>
            <span className="dash-avatar" aria-hidden="true">
              {initials}
            </span>
          </div>
        </header>
        <main id="dashboard-main" tabIndex={-1} className="dash-content">
          {children}
        </main>
      </div>
    </div>
  );
}
