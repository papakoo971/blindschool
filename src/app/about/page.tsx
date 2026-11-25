import type { Metadata } from "next";
import { InfoPage } from "@/components/info-page";
import { SITE_NAME } from "@/lib/site";

export const metadata: Metadata = { title: "서비스 소개" };

export default function AboutPage() {
  return (
    <InfoPage title="서비스 소개">
      <p>
        {SITE_NAME}은 교원이 학교를 찾고, 같은 지역 동료 교원에게 묻고 답하는 곳이에요. 지금은
        경상북도 구미·김천·경산·칠곡에서 시범 운영을 준비하고 있어요.
      </p>
      <p>
        학교 기본 정보는 누구나 볼 수 있어요. 지역 게시판은 교원 인증을 마친 분만 쓸 수 있도록
        준비 중이에요.
      </p>
      <p className="text-sm text-muted-foreground">
        학교 정보는 나이스 교육정보 개방 포털의 공개 자료를 바탕으로 해요.
      </p>
    </InfoPage>
  );
}
