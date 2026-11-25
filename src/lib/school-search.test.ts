import { describe, expect, it } from "vitest";
import {
  MAX_QUERY_LENGTH,
  escapeLikePattern,
  hasFilters,
  pageWindow,
  parseSchoolSearch,
  schoolSearchHref,
} from "./school-search";

describe("parseSchoolSearch", () => {
  it("올바른 값을 그대로 읽는다", () => {
    expect(parseSchoolSearch({ q: " 한빛 ", region: "gumi", level: "middle", page: "3" })).toEqual({
      q: "한빛",
      region: "gumi",
      level: "middle",
      page: 3,
    });
  });

  it("잘못된 값은 전체·1쪽으로 바꾼다", () => {
    expect(parseSchoolSearch({ region: "seoul", level: "x", page: "-2" })).toEqual({
      q: "",
      region: null,
      level: null,
      page: 1,
    });
    expect(parseSchoolSearch({ page: "abc" }).page).toBe(1);
  });

  it("같은 이름이 여러 번 오면 첫 값을 쓴다", () => {
    expect(parseSchoolSearch({ region: ["chilgok", "gumi"] }).region).toBe("chilgok");
  });

  it("너무 긴 검색어는 자른다", () => {
    expect(parseSchoolSearch({ q: "가".repeat(200) }).q).toHaveLength(MAX_QUERY_LENGTH);
  });
});

describe("schoolSearchHref", () => {
  it("기본값은 주소에 넣지 않는다", () => {
    expect(schoolSearchHref({ q: "", region: null, level: null, page: 1 })).toBe("/schools");
  });
  it("조건과 쪽을 주소로 만든다", () => {
    expect(schoolSearchHref({ q: "누리", region: "gyeongsan", level: null, page: 2 })).toBe(
      "/schools?q=%EB%88%84%EB%A6%AC&region=gyeongsan&page=2",
    );
  });
});

describe("hasFilters", () => {
  it("검색어나 필터가 하나라도 있으면 true", () => {
    expect(hasFilters({ q: "", region: null, level: null, page: 1 })).toBe(false);
    expect(hasFilters({ q: "", region: null, level: "high", page: 1 })).toBe(true);
  });
});

describe("escapeLikePattern", () => {
  it("%, _, \\ 를 글자 그대로 찾도록 바꾼다", () => {
    expect(escapeLikePattern("50%_a\\b")).toBe("50\\%\\_a\\\\b");
  });
});

describe("pageWindow", () => {
  it("7쪽 이하는 모두 보인다", () => {
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
  });
  it("많으면 처음·끝·현재 주변만 보이고 사이는 줄인다", () => {
    expect(pageWindow(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
    expect(pageWindow(1, 10)).toEqual([1, 2, null, 10]);
    expect(pageWindow(10, 10)).toEqual([1, null, 9, 10]);
  });
});
