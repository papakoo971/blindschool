import {
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// 파일럿 지역: 경상북도 구미시·김천시·경산시·칠곡군 (docs/PRD.md 11절 D2)
export const regionEnum = pgEnum("school_region", [
  "gumi",
  "gimcheon",
  "gyeongsan",
  "chilgok",
]);

// 나이스 학교종류명을 화면의 학교급으로 묶는다. 각종학교 등은 other.
export const schoolLevelEnum = pgEnum("school_level", [
  "elementary",
  "middle",
  "high",
  "special",
  "other",
]);

export const schools = pgTable(
  "schools",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    // 출처 식별자: (교육청 코드, 표준 학교 코드)로 한 학교를 가리킨다.
    officeCode: text("office_code").notNull(),
    sourceSchoolCode: text("source_school_code").notNull(),
    name: text("name").notNull(),
    region: regionEnum("region").notNull(),
    level: schoolLevelEnum("level").notNull(),
    // 원본 학교종류명 (예: 중학교, 각종학교). 학교급 묶음과 별개로 보존한다.
    levelSourceName: text("level_source_name").notNull(),
    address: text("address"),
    homepage: text("homepage"),
    source: text("source").notNull().default("나이스 교육정보 개방 포털"),
    // 출처가 밝힌 자료 기준일과, 우리가 마지막으로 가져온 시각을 따로 둔다.
    sourceUpdatedOn: date("source_updated_on"),
    lastImportedAt: timestamp("last_imported_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [
    uniqueIndex("schools_source_uq").on(t.officeCode, t.sourceSchoolCode),
    index("schools_region_level_idx").on(t.region, t.level),
    index("schools_name_idx").on(t.name),
  ],
);

export const importStatusEnum = pgEnum("school_import_status", [
  "success",
  "failed",
  // 적재량이 비정상적으로 줄어 반영을 보류한 경우
  "held",
]);

export const schoolImports = pgTable("school_imports", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  // 어느 출처의 적재인지. 급감 판정은 같은 출처의 직전 성공과 비교한다.
  officeCode: text("office_code").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  status: importStatusEnum("status").notNull(),
  fetchedCount: integer("fetched_count").notNull().default(0),
  upsertedCount: integer("upserted_count").notNull().default(0),
  deactivatedCount: integer("deactivated_count").notNull().default(0),
  message: text("message"),
});

export type School = typeof schools.$inferSelect;
export type NewSchool = typeof schools.$inferInsert;
export type Region = (typeof regionEnum.enumValues)[number];
export type SchoolLevel = (typeof schoolLevelEnum.enumValues)[number];
