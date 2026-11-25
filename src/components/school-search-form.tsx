import Form from "next/form";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { REGIONS, SCHOOL_LEVELS } from "@/lib/school-codes";
import { MAX_QUERY_LENGTH, type SchoolSearch } from "@/lib/school-search";

type Props = {
  defaults?: Partial<Pick<SchoolSearch, "q" | "region" | "level">>;
  // 홈과 결과 화면에 폼이 하나씩만 있지만, 라벨 연결이 겹치지 않도록 id 앞머리를 받는다.
  idPrefix?: string;
};

/**
 * 학교명·지역·학교급 검색 폼. GET으로 /schools에 보낸다.
 * 데스크톱은 한 줄(학교명 넓게), 모바일은 학교명 → 지역·학교급 → 버튼 순으로 쌓는다.
 * 새 검색은 1쪽부터 보이도록 page는 보내지 않는다.
 */
export function SchoolSearchForm({ defaults = {}, idPrefix = "search" }: Props) {
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <Form action="/schools" role="search" aria-label="학교 검색">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_10rem_10rem_auto] md:items-end">
        <div className="grid gap-2">
          <label htmlFor={id("q")} className="text-sm font-medium">
            학교명
          </label>
          <Input
            id={id("q")}
            name="q"
            type="search"
            defaultValue={defaults.q ?? ""}
            maxLength={MAX_QUERY_LENGTH}
            placeholder="예: 한빛초등학교"
            autoComplete="off"
            className="h-11 bg-background text-base md:text-base"
          />
        </div>
        <div className="grid grid-cols-1 gap-4 min-[400px]:grid-cols-2 md:contents">
          <div className="grid gap-2">
            <label htmlFor={id("region")} className="text-sm font-medium">
              지역
            </label>
            <NativeSelect id={id("region")} name="region" defaultValue={defaults.region ?? ""}>
              <option value="">전체</option>
              {REGIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-2">
            <label htmlFor={id("level")} className="text-sm font-medium">
              학교급
            </label>
            <NativeSelect id={id("level")} name="level" defaultValue={defaults.level ?? ""}>
              <option value="">전체</option>
              {SCHOOL_LEVELS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        <Button type="submit" className="h-11 w-full px-6 text-base md:w-auto">
          학교 검색
        </Button>
      </div>
    </Form>
  );
}
