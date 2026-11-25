// 서비스 이름은 확정 전이다(docs/PRD.md 11절 D1). 이름이 정해지면 이 값만 바꾼다.
export const SITE_NAME = "블라인드 스쿨";

export const SITE_DESCRIPTION =
  "교원이 학교를 찾고 같은 지역 동료 교원에게 묻고 답하는 곳";

export const FOOTER_LINKS = [
  { href: "/about", label: "서비스 소개" },
  { href: "/privacy", label: "개인정보 처리방침" },
  { href: "/terms", label: "이용약관" },
  { href: "/contact", label: "문의" },
] as const;
