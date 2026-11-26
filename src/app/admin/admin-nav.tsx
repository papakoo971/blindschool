import Link from "next/link";

const LINKS = [
  { href: "/admin", label: "운영 첫 화면" },
  { href: "/admin/verifications", label: "교원 인증" },
  { href: "/admin/reports", label: "신고" },
  { href: "/admin/school-reports", label: "학교 정보 제보" },
  { href: "/admin/members", label: "회원" },
];

export function AdminNav({ current }: { current: string }) {
  return (
    <nav aria-label="운영 메뉴" className="mb-6 border-b pb-3">
      <ul className="flex flex-wrap gap-1 text-sm">
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              aria-current={l.href === current ? "page" : undefined}
              className="inline-flex min-h-11 items-center rounded-md px-3 hover:bg-accent aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
