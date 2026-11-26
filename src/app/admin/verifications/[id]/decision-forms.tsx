"use client";
import { useActionState, useState } from "react";
import { CheckboxField, Notice, SelectField, SubmitButton, TextField } from "@/components/form-parts";
import type { PositionCategory } from "@/db/teacher-schema";
import { REGIONS } from "@/lib/school-codes";
import { approveAction, rejectAction, type DecisionState } from "../actions";

const CATEGORY_OPTIONS: { value: PositionCategory; label: string }[] = [
  { value: "teacher", label: "교사 (기간제 포함)" },
  { value: "senior_teacher", label: "수석교사" },
  { value: "administrator", label: "교감·교장" },
  { value: "supervisor", label: "교육전문직" },
];

export function DecisionForms({
  requestId,
  defaultCategory,
  defaultFixedTerm,
  rejectReasons,
}: {
  requestId: number;
  defaultCategory: PositionCategory;
  defaultFixedTerm: boolean;
  rejectReasons: string[];
}) {
  const [approveState, approve, approving] = useActionState<DecisionState, FormData>(approveAction, {});
  const [rejectState, reject, rejecting] = useActionState<DecisionState, FormData>(rejectAction, {});
  const [fixedTerm, setFixedTerm] = useState(defaultFixedTerm);
  const [reason, setReason] = useState("");

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <form action={approve} className="grid content-start gap-4 rounded-xl border p-4" aria-labelledby="approve-heading">
        <h2 id="approve-heading" className="text-lg font-semibold">
          승인
        </h2>
        {approveState.message && <Notice tone="error">{approveState.message}</Notice>}
        <input type="hidden" name="requestId" value={requestId} />
        <SelectField id="approve-region" name="region" label="소속 지역" defaultValue="" required>
          <option value="" disabled>
            골라 주세요
          </option>
          {REGIONS.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </SelectField>
        <SelectField id="approve-category" name="positionCategory" label="직위 분류" defaultValue={defaultCategory}>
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
            required
          />
        )}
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
