import { randomBytes } from "node:crypto";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { storageDir } from "@/lib/storage";

export type Mail = { to: string; subject: string; text: string };

/**
 * 메일 보내기. MAIL_TRANSPORT로 고른다.
 * - dev: storage/dev-mail/에 JSON으로 남긴다(개발·테스트). 운영에서는 쓰지 않는다.
 * - smtp: 메일 릴레이가 정해지면 구현한다(docs/PRD.md D6).
 */
export async function sendMail(mail: Mail): Promise<void> {
  const transport = process.env.MAIL_TRANSPORT;
  if (transport === "dev") {
    const dir = path.join(storageDir(), "dev-mail");
    await mkdir(dir, { recursive: true });
    const name = `${Date.now()}-${randomBytes(4).toString("hex")}.json`;
    // 임시 이름으로 다 쓴 뒤 바꿔, 읽는 쪽이 반쯤 쓰인 파일을 보지 않게 한다.
    const tmp = path.join(dir, `${name}.tmp`);
    await writeFile(tmp, JSON.stringify({ ...mail, sentAt: new Date().toISOString() }, null, 2), "utf8");
    await rename(tmp, path.join(dir, name));
    // 받는 사람과 제목만 남긴다. 본문의 링크는 파일에서 본다.
    console.info(`[개발 메일함] ${mail.to} · ${mail.subject} → storage/dev-mail/${name}`);
    return;
  }
  throw new Error(
    `MAIL_TRANSPORT=${transport ?? "(없음)"}: 메일 발송 방식이 설정되지 않았습니다. 개발 중에는 dev를 쓰세요.`,
  );
}

export function verificationMail(to: string, url: string, siteName: string): Mail {
  return {
    to,
    subject: `[${siteName}] 이메일 주소를 확인해 주세요`,
    text: [
      `${siteName}에 가입해 주셔서 고맙습니다.`,
      "",
      "아래 주소를 열어 이메일 확인을 마쳐 주세요. 주소는 1시간 동안 쓸 수 있어요.",
      url,
      "",
      "가입한 적이 없다면 이 메일을 무시해 주세요.",
    ].join("\n"),
  };
}

export function resetPasswordMail(to: string, url: string, siteName: string): Mail {
  return {
    to,
    subject: `[${siteName}] 비밀번호 다시 정하기`,
    text: [
      "비밀번호를 다시 정하려면 아래 주소를 열어 주세요. 주소는 1시간 동안 쓸 수 있어요.",
      url,
      "",
      "요청한 적이 없다면 이 메일을 무시해 주세요. 비밀번호는 바뀌지 않아요.",
    ].join("\n"),
  };
}

export function expiryNoticeMail(to: string, expiresOn: string, siteName: string): Mail {
  const [y, m, d] = expiresOn.split("-").map(Number);
  return {
    to,
    subject: `[${siteName}] 교원 인증이 ${m}월 ${d}일에 끝나요`,
    text: [
      `교원 인증이 ${y}년 ${m}월 ${d}일까지예요. 그 뒤에는 지역 게시판을 볼 수 없어요.`,
      "재계약했다면 새 재직증명서로 다시 인증해 주세요. 계정과 쓴 글은 그대로 남아요.",
      "",
      "교원 인증 화면에서 다시 신청할 수 있어요.",
    ].join("\n"),
  };
}
