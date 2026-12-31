"use client";

// 표(넓은 화면)와 카드 목록(휴대폰) — ERP 새 화면 키트의 표와 같은 모양.

import type { ReactNode } from "react";
import { cx } from "@wedly/ui-shared/design/cx";
import { Skeleton } from "@wedly/ui-shared/design/skeleton";
import { RING } from "./parts";

export const TH = "whitespace-nowrap bg-background-secondary-default px-3 py-2 text-left font-medium text-text-secondary";
export const TD = "px-3 py-2.5 text-body-regular text-text-primary";
export const TD_NOWRAP = `${TD} whitespace-nowrap tabular-nums`;
export const TD_NUM = `${TD_NOWRAP} text-right`;
export const ROW = "border-t border-separator-border";
export const ROW_OPEN = `${ROW} cursor-pointer hover:bg-background-primary-hover`;
/** 첫 칸의 여는 단추 — 누름이 줄로 올라가 줄이 열린다(글쇠로도 열리게). */
export const CELL_BUTTON = `rounded text-left text-body-semibold text-text-primary ${RING}`;

export function DataTable({ label, head, children }: { label: string; head: readonly { name: string; right?: boolean; hidden?: boolean }[]; children: ReactNode }) {
  return (
    <div className="thin-scroll overflow-x-auto rounded-2lg border border-border-table bg-background-inner-default max-sm:hidden">
      <table aria-label={label} className="w-full border-collapse">
        <thead className="text-body-2-medium">
          <tr>
            {head.map((column) => (
              <th key={column.name} scope="col" className={cx(TH, column.right && "text-right")}>
                {column.hidden ? <span className="sr-only">{column.name}</span> : column.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function CardList({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul aria-label={label} className="divide-y divide-separator-border overflow-hidden rounded-2lg border border-border-table bg-background-inner-default sm:hidden">
      {children}
    </ul>
  );
}

export function CardRow({ name, sub, value, onOpen, children }: {
  name: string;
  sub: string;
  value: ReactNode;
  onOpen?: () => void;
  children?: ReactNode;
}) {
  const body = (
    <>
      <span className="min-w-0">
        <span className="block break-keep text-body-semibold text-text-primary">{name}</span>
        <span className="mt-0.5 block break-words text-body-2-regular text-text-secondary">{sub}</span>
      </span>
      <span className="shrink-0 text-body-medium tabular-nums text-text-primary">{value}</span>
    </>
  );
  const row = "flex min-h-14 w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left";
  return (
    <li>
      {onOpen ? (
        <button type="button" onClick={onOpen} className={cx(row, "hover:bg-background-primary-hover", RING)}>
          {body}
        </button>
      ) : (
        <div className={row}>{body}</div>
      )}
      {children && <div className="px-3.5 pb-2.5">{children}</div>}
    </li>
  );
}

/** 불러오는 동안 — 「없음」 글 대신 자리만 먼저 보인다. */
export function Waiting() {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-2 rounded-2lg border border-border-table bg-background-inner-default p-4">
      <span className="sr-only">불러오는 중입니다</span>
      <Skeleton className="block h-4 w-full" />
      <Skeleton className="block h-4 w-5/6" />
      <Skeleton className="block h-4 w-2/3" />
    </div>
  );
}
