"use client";

// ERP 새 화면 키트(@/components/screen)의 작은 그림 부품을 같은 모양·같은 클래스로 옮긴 것.
// 꾸러미에서는 ERP 키트를 부를 수 없어서 여기 둔다. 색은 WEDLY 토큰 이름만 쓴다.

import type { ComponentType, ReactNode } from "react";
import { Info, TriangleAlert } from "lucide-react";
import { cx } from "@wedly/ui-shared/design/cx";

export type Tone = "blue" | "green" | "orange" | "red" | "gray";

export type ScreenIcon = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

const DOT: Record<Tone, string> = {
  blue: "bg-status-blue-text",
  green: "bg-status-positive-text",
  orange: "bg-status-orange-text",
  red: "bg-status-negative-text",
  gray: "bg-text-tertiary",
};

const TILE: Record<Tone, string> = {
  blue: "bg-status-blue-background text-status-blue-text",
  green: "bg-status-lime-background text-status-lime-text",
  orange: "bg-status-orange-background text-status-orange-text",
  red: "bg-status-rose-background text-status-rose-text",
  gray: "bg-background-tertiary-default text-text-secondary",
};

/** history-helpers 딱지의 색 갈래 → 화면 점 색. */
export const BADGE_TONE: Record<string, Tone> = { default: "gray", blue: "blue", green: "green", red: "red", yellow: "orange", purple: "blue" };

/** 창 머리의 닫기 단추를 휴대폰에서 40px 로 키운다. */
export const PHONE_CLOSE = "max-sm:[&_button]:size-10";
export const RING = "outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-offset-1";

export function Pill({ tone = "gray", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-border-card bg-background-inner-default px-2 text-body-2-medium text-text-primary", className)}>
      <span aria-hidden className={cx("size-1.5 rounded-full", DOT[tone])} />
      {children}
    </span>
  );
}

export function Tile({ icon: Icon, tone = "gray", big }: { icon: ScreenIcon; tone?: Tone; big?: boolean }) {
  return (
    <span aria-hidden className={cx("flex shrink-0 items-center justify-center", big ? "size-10 rounded-2lg" : "size-8 rounded-full", TILE[tone])}>
      <Icon className={big ? "size-5" : "size-[18px]"} />
    </span>
  );
}

export function Notice({ tone = "blue", title, children, right }: { tone?: "blue" | "orange" | "red"; title: string; children?: ReactNode; right?: ReactNode }) {
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-2-5xl border border-border-card bg-background-inner-default p-3.5">
      <Tile icon={tone === "blue" ? Info : TriangleAlert} tone={tone} />
      <div className="min-w-0 flex-1 basis-60">
        <p className="break-keep text-body-semibold text-text-primary">{title}</p>
        {children && <div className="mt-0.5 break-keep text-body-regular text-text-secondary">{children}</div>}
      </div>
      {right && <div className="flex shrink-0 flex-wrap gap-2">{right}</div>}
    </div>
  );
}

export function Sheet({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("min-w-0 rounded-2lg bg-background-inner-default p-4", className)}>{children}</div>;
}

/** 제목이 있는 묶음 칸. flat 이면 안쪽 흰 판을 만들지 않는다. */
export function Panel({ title, note, right, children, flat }: { title?: string; note?: ReactNode; right?: ReactNode; children: ReactNode; flat?: boolean }) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-2.5 rounded-2-5xl border border-border-card bg-background-secondary-default p-2.5">
      {title && (
        <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-3 gap-y-1 px-1.5 pt-1.5">
          <div className="min-w-0">
            <h3 className="text-headline-semibold text-text-primary">{title}</h3>
            {note && <p className="mt-0.5 break-keep text-body-2-regular text-text-secondary">{note}</p>}
          </div>
          {right}
        </div>
      )}
      {flat ? children : <Sheet>{children}</Sheet>}
    </section>
  );
}

export function Empty({ icon: Icon, title, text }: { icon: ScreenIcon; title: string; text: string }) {
  return (
    <div className="flex items-start gap-3">
      <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-2lg bg-background-tertiary-default text-accent-600 dark:text-accent-300">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="break-keep text-body-semibold text-text-primary">{title}</p>
        <p className="mt-0.5 break-keep text-body-regular text-text-secondary">{text}</p>
      </div>
    </div>
  );
}

export function Line({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="shrink-0 text-body-2-regular text-text-secondary">{name}</dt>
      <dd className="min-w-0 break-keep text-right text-body-medium text-text-primary">{children}</dd>
    </div>
  );
}

export function Hint({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("break-keep text-body-2-regular text-text-secondary", className)}>{children}</p>;
}

export function Foot({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-end gap-2 max-sm:flex-col-reverse max-sm:items-stretch">{children}</div>;
}

/** 고객이 받는 말풍선 모양. */
export function Bubble({ from, head, children }: { from: string; head?: string; children: ReactNode }) {
  return (
    <div role="group" aria-label="고객이 받는 모습" className="rounded-2lg bg-background-tertiary-default p-4">
      <p className="mb-1.5 text-body-2-medium text-text-secondary">{from}</p>
      <div className="max-w-[300px] overflow-hidden rounded-2lg rounded-tl-sm bg-background-inner-default">
        {head && <p className="border-b border-separator-border bg-status-yellow-background px-3.5 py-2 text-body-2-semibold text-text-primary">{head}</p>}
        <div className="whitespace-pre-line break-keep px-3.5 py-3 text-body-regular text-text-primary">{children}</div>
      </div>
    </div>
  );
}
