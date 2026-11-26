import { ChevronDownIcon, CircleAlertIcon, CircleCheckIcon, InfoIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const inputClass =
  "h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive";

/** 라벨·설명·오류를 입력과 연결한 텍스트 입력. 오류는 aria-describedby로 읽힌다. */
export function TextField({
  id,
  label,
  hint,
  error,
  className,
  ...props
}: { id: string; label: string; hint?: ReactNode; error?: string } & ComponentProps<"input">) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ");
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={cn(inputClass, className)}
        {...props}
      />
      {error && (
        <p id={`${id}-error`} className="flex items-start gap-1 text-sm text-destructive">
          <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

export function SelectField({
  id,
  label,
  error,
  children,
  ...props
}: { id: string; label: string; error?: string } & ComponentProps<"select">) {
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(inputClass, "appearance-none pr-9")}
          {...props}
        >
          {children}
        </select>
        <ChevronDownIcon
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
      </div>
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function CheckboxField({
  id,
  children,
  error,
  ...props
}: { id: string; children: ReactNode; error?: string } & ComponentProps<"input">) {
  return (
    <div className="grid gap-1">
      <div className="flex items-start gap-3">
        <input
          id={id}
          type="checkbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="mt-0.5 size-5 shrink-0 accent-primary"
          {...props}
        />
        <label htmlFor={id} className="text-sm leading-relaxed">
          {children}
        </label>
      </div>
      {error && (
        <p id={`${id}-error`} className="pl-8 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

const noticeStyles = {
  error: { box: "bg-destructive-bg text-destructive", Icon: CircleAlertIcon },
  success: { box: "bg-success-bg text-success", Icon: CircleCheckIcon },
  warning: { box: "bg-warning-bg text-warning", Icon: InfoIcon },
  info: { box: "bg-muted text-foreground", Icon: InfoIcon },
} as const;

/** 상태 안내. 색과 함께 아이콘·글자로 상태를 알린다. 오류는 즉시 읽히도록 alert. */
export function Notice({
  tone,
  title,
  children,
  className,
}: {
  tone: keyof typeof noticeStyles;
  title?: string;
  children?: ReactNode;
  className?: string;
}) {
  const { box, Icon } = noticeStyles[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex gap-3 rounded-xl p-4", box, className)}>
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="grid gap-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? "text-foreground" : undefined}>{children}</div>}
      </div>
    </div>
  );
}

export function SubmitButton({
  pending,
  children,
  pendingLabel,
  className,
  ...props
}: { pending?: boolean; pendingLabel?: string } & ComponentProps<"button">) {
  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className={cn(
        "inline-flex h-11 items-center justify-center rounded-lg bg-primary px-5 text-base font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60",
        className,
      )}
      {...props}
    >
      {pending ? (pendingLabel ?? "처리하는 중…") : children}
    </button>
  );
}

export function PageShell({ title, lead, children }: { title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1120px] px-4 py-8 md:py-12">
      <div className="max-w-[28rem]">
        <h1 className="text-[30px] font-bold leading-tight md:text-[36px]">{title}</h1>
        {lead && <p className="mt-3 text-muted-foreground">{lead}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}
