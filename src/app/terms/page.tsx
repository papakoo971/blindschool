import type { Metadata } from "next";
import { InfoPage, PreparingNotice } from "@/components/info-page";

export const metadata: Metadata = { title: "이용약관" };

export default function TermsPage() {
  return (
    <InfoPage title="이용약관">
      <PreparingNotice>
        이용약관을 준비하고 있어요. 회원 가입을 받기 전에 이곳에 공개할게요.
      </PreparingNotice>
    </InfoPage>
  );
}
