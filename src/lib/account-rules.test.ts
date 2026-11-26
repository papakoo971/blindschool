import { describe, expect, it } from "vitest";
import { checkAlias, resolveTeacherStatus, safeNextPath, todayInKorea } from "./account-rules";

describe("checkAlias", () => {
  it.each(["구미쌤", "Teacher01", "가나", "열두글자별칭입니다요요"])("허용: %s", (a) => {
    expect(checkAlias(a)).toEqual({ ok: true, alias: a });
  });

  it("앞뒤 공백은 지운다", () => {
    expect(checkAlias("  구미쌤 ")).toEqual({ ok: true, alias: "구미쌤" });
  });

  it.each([
    ["가", "2~12자"],
    ["열세글자별칭입니다요요요요", "2~12자"],
    ["구미 쌤", "한글, 영문, 숫자"],
    ["쌤!", "한글, 영문, 숫자"],
    ["ㄱㄴ", "한글, 영문, 숫자"],
    ["김천운영자", "오해"],
    ["ADMIN2", "오해"],
    [null, "2~12자"],
  ])("거부: %s", (a, msg) => {
    const r = checkAlias(a);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain(msg);
  });
});

describe("safeNextPath", () => {
  it.each(["/", "/schools?q=1", "/community/new?region=gumi"])("허용: %s", (p) => {
    expect(safeNextPath(p)).toBe(p);
  });
  it.each(["https://evil.com", "//evil.com", "/\\evil.com", "evil", "/api/auth/sign-out", "/a\nb", 3])(
    "거부: %s",
    (p) => {
      expect(safeNextPath(p)).toBe("/");
    },
  );
});

describe("todayInKorea", () => {
  it("UTC 15시는 한국 다음 날이다", () => {
    expect(todayInKorea(new Date("2026-03-01T15:30:00Z"))).toBe("2026-03-02");
  });
});

describe("resolveTeacherStatus", () => {
  const today = "2026-11-26";
  const approved = { status: "approved" as const, expiresOn: null };

  it("기록이 없으면 none", () => {
    expect(resolveTeacherStatus({ credential: null, latestRequestStatus: null, today })).toBe("none");
  });
  it("검토 중 신청이 있으면 pending", () => {
    expect(resolveTeacherStatus({ credential: null, latestRequestStatus: "pending", today })).toBe("pending");
  });
  it("승인 자격이 있으면 approved", () => {
    expect(resolveTeacherStatus({ credential: approved, latestRequestStatus: "approved", today })).toBe(
      "approved",
    );
  });
  it("만료일 당일까지는 approved, 다음 날부터 expired", () => {
    expect(
      resolveTeacherStatus({ credential: { status: "approved", expiresOn: today }, latestRequestStatus: "approved", today }),
    ).toBe("approved");
    expect(
      resolveTeacherStatus({
        credential: { status: "approved", expiresOn: "2026-11-25" },
        latestRequestStatus: "approved",
        today,
      }),
    ).toBe("expired");
  });
  it("취소된 자격은 revoked", () => {
    expect(
      resolveTeacherStatus({ credential: { status: "revoked", expiresOn: null }, latestRequestStatus: "approved", today }),
    ).toBe("revoked");
  });
  it("자격 없이 반려만 있으면 rejected", () => {
    expect(resolveTeacherStatus({ credential: null, latestRequestStatus: "rejected", today })).toBe("rejected");
  });
  it("만료된 회원이 다시 신청하면 pending", () => {
    expect(
      resolveTeacherStatus({ credential: { status: "expired", expiresOn: null }, latestRequestStatus: "pending", today }),
    ).toBe("pending");
  });
});
