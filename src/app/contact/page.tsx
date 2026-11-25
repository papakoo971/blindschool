import type { Metadata } from "next";
import { InfoPage, PreparingNotice } from "@/components/info-page";

export const metadata: Metadata = { title: "문의" };

export default function ContactPage() {
  return (
    <InfoPage title="문의">
      <PreparingNotice>
        문의 창구를 준비하고 있어요. 운영 연락처가 정해지면 이곳에 안내할게요.
      </PreparingNotice>
    </InfoPage>
  );
}
