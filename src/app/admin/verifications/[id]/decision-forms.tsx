"use client";
import { useActionState, useState } from "react";
import { CheckboxField, Notice, SelectField, SubmitButton, TextField } from "@/components/form-parts";
import type { Region } from "@/db/schema";
import type { PositionCategory } from "@/db/teacher-schema";
import { REGIONS } from "@/lib/school-codes";
import { approveAction, rejectAction, type DecisionState } from "../actions";

const CATEGORY_OPTIONS: { value: PositionCategory; label: string }[] = [
  { value: "teacher", label: "교사 (기간제 포함)" },
  { value: "senior_teacher", label: "수석교사" },
  { value: "administrator", label: "교감·교장" },
  { value: "supervisor", label: "교육전문직" },
];

const METHODS = ["정부24 문서확인번호 조회", "발급 기관 전화 확인"];

export function DecisionForms({
  requestId,
  defaults,
  rejectReasons,
}: {
  requestId: number;
  defaults: { region: Region | null; category: PositionCategory; isFixedTerm: boolean; expiresOn: string | null };
  rejectReasons: string[];
}) {
  const [approveState, approve, approving] = useActionState<DecisionState, FormData>(approveAction, {});
  const [rejectState, reject, rejecting] = useActionState<DecisionState, FormData>(rejectAction, {});
  const [fixedTerm, setFixedTerm] = useState(defaults.isFixedTerm);
  const [reason, setReason] = useState("");

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <form action={approve} className="grid content-start gap-4 rounded-xl border p-4" aria-labelledby="approve-heading">
        <h2 id="approve-heading" className="text-lg font-semibold">
          2. 승인
        </h2>
        {approveState.message && <Notice tone="error">{approveState.message}</Notice>}
        <input type="hidden" name="requestId" value={requestId} />
        <SelectField id="approve-region" name="region" label="소속 지역" defaultValue={defaults.region ?? ""} required>
          <option value="" disabled>
            골라 주세요
          </option>
          {REGIONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </SelectField>
        <SelectField id="approve-category" name="positionCategory" label="직위 분류" defaultValue={defaults.category}>
          {CATEGORY_OPTIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </SelectField>
        <CheckboxField
          id="approve-fixed"
          name="isFixedTerm"
          checked={fixedTerm}
          onChange={(e) => setFixedTerm(e.currentTarget.checked)}
        >
          기간제 교원
        </CheckboxField>
        {fixedTerm && (
          <TextField
            id="approve-expires"
            name="expiresOn"
            type="date"
            label="재직 기간 종료일"
            hint="이 날까지 게시판을 쓸 수 있어요."
            defaultValue={defaults.expiresOn ?? ""}
            required
          />
        )}
        <fieldset className="grid gap-3 rounded-lg bg-muted p-3">
          <legend className="sr-only">진위확인</legend>
          <SelectField id="approve-method" name="authenticityMethod" label="진위확인 방법" defaultValue={METHODS[0]}>
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </SelectField>
          <CheckboxField id="approve-authentic" name="authenticityConfirmed">
            발급처에서 진위를 확인했고, 내용이 제출한 문서와 같아요. (필수)
          </CheckboxField>
        </fieldset>
        <SubmitButton pending={approving} pendingLabel="승인하는 중…">
          승인하고 파일 지우기
        </SubmitButton>
      </form>

      <form action={reject} className="grid content-start gap-4 rounded-xl border p-4" aria-labelledby="reject-heading">
        <h2 id="reject-heading" className="text-lg font-semibold">
          반려
        </h2>
        {rejectState.message && <Notice tone="error">{rejectState.message}</Notice>}
        <input type="hidden" name="requestId" value={requestId} />
        <SelectField
          id="reject-reason"
          name="reason"
          label="반려 사유"
          value={reason}
          onChange={(e) => setReason(e.currentTarget.value)}
          required
        >
          <option value="" disabled>
            골라 주세요
          </option>
          {rejectReasons.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
          <option value="other">직접 쓰기</option>
        </SelectField>
        {reason === "other" && (
          <TextField
            id="reject-custom"
            name="customReason"
            label="사유"
            maxLength={200}
            hint="신청자에게 그대로 보여요. 이름·학교명은 쓰지 마세요."
            required
          />
        )}
        <SubmitButton
          pending={rejecting}
          pendingLabel="반려하는 중…"
          className="bg-destructive hover:bg-destructive/90"
        >
          반려하고 파일 지우기
        </SubmitButton>
      </form>
    </div>
  );
}
