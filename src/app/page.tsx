// 홈 검색 폼은 P0 4단계에서 만든다. 지금은 뼈대와 글꼴·색 적용만 확인한다.
export default function Home() {
  return (
    <section className="bg-muted">
      <div className="mx-auto w-full max-w-[1120px] px-4 py-12 md:py-16">
        <h1 className="text-[30px] font-bold leading-tight md:text-[40px]">
          어느 학교를 찾고 있나요?
        </h1>
        <p className="mt-3 text-muted-foreground">
          경상북도 구미·김천·경산·칠곡의 학교를 찾아볼 수 있어요.
        </p>
      </div>
    </section>
  );
}
