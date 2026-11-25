import type { Metadata } from "next";
import { InfoPage, PreparingNotice } from "@/components/info-page";

export const metadata: Metadata = { title: "개인정보 처리방침" };

export default function PrivacyPage() {
  return (
    <InfoPage title="개인정보 처리방침">
      <PreparingNotice>
        개인정보 처리방침을 준비하고 있어요. 회원 가입을 받기 전에 이곳에 공개할게요.
      </PreparingNotice>
      <p>
        지금 제공하는 학교 찾기는 로그인 없이 쓰며, 회원 개인정보를 받지 않아요.
      </p>
    </InfoPage>
  );
}
