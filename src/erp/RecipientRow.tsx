"use client";

// 받을 분 한 줄 — 확인 칸, 업체·대표, 전화·계약, 이메일 직접 입력, 보낼 수 있는지.

import { Button } from "@wedly/ui-shared/design/button";
import { Checkbox } from "@wedly/ui-shared/design/checkbox";
import { cx } from "@wedly/ui-shared/design/cx";
import { Input } from "@wedly/ui-shared/design/input";
import { toast } from "@wedly/ui-shared/design/toast";
import { displayPhone } from "../screen/bulk-ui";
import { MANUAL_EMAIL_FORMAT_ERROR, bouncedNote, isBouncedTarget, isRefunded, sourceBadgeOf } from "../screen/step1-helpers";
import { keyOf, type Target } from "../screen/useBulkState";
import type { Bulk } from "./labels";
import { shortDate, whyNot } from "./labels";
import { Pill, RING } from "./parts";

const EMAIL_ASK = "이메일 주소를 확인해 주세요.";

function EmailArea({ s, target, who }: { s: Bulk; target: Target; who: string }) {
  const key = keyOf(target);
  const edit = s.manualEdits.get(key);
  if (edit) {
    const error = edit.error === MANUAL_EMAIL_FORMAT_ERROR ? EMAIL_ASK : edit.error;
    const put = () => {
      if (!edit.draft.includes("@")) {
        toast.error(EMAIL_ASK);
        return;
      }
      s.saveManualEmail(target);
    };
    return (
      <div className="mt-1 flex flex-col gap-1">
        <div className="flex flex-wrap items-start gap-2">
          <Input
            aria-label={`${who} 이메일`}
            placeholder="name@example.com"
            type="email"
            autoFocus
            value={edit.draft}
            isInvalid={Boolean(error)}
            errorMessage={error}
            onChange={(next) => s.changeManualEmail(key, next)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                put();
              } else if (event.key === "Escape") {
                event.preventDefault();
                s.cancelManualEmail(key);
              }
            }}
            className="min-w-0 flex-1 basis-48"
          />
          <Button size="small" variant="secondary" className="shrink-0 max-sm:h-10" onClick={put}>
            넣기
          </Button>
          <Button size="small" variant="ghost" className="shrink-0 max-sm:h-10" onClick={() => s.cancelManualEmail(key)}>
            취소
          </Button>
        </div>
        <Checkbox size="sm" className="min-h-8 max-sm:min-h-10" isSelected={edit.persist} onChange={() => s.toggleManualPersist(key)}>
          고객 자료에도 저장
        </Checkbox>
      </div>
    );
  }
  if (target.email) {
    const manual = s.manualEmails.get(key);
    return (
      <p className="break-all">
        {target.email}
        {manual && <span className="ml-1.5 text-text-secondary">· 직접 입력 · {manual.persist ? "자료 저장" : "이번만"}</span>}
      </p>
    );
  }
  const note = isBouncedTarget(target) ? bouncedNote(target) : "";
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      {note && <span className="min-w-0 break-all">{note}</span>}
      <Button size="xs" variant="secondary" className="max-sm:h-10" onClick={() => s.startManualEmail(key)}>
        이메일 직접 입력
      </Button>
    </div>
  );
}

export function RecipientRow({ s, target, onOpenCompany }: { s: Bulk; target: Target; onOpenCompany?: (rowId: string) => void }) {
  const who = target.companyName || target.representative || displayPhone(target);
  const source = sourceBadgeOf(target.source)?.label;
  const name = target.companyName || "-";
  return (
    <li className="flex items-start gap-3 py-2.5 max-sm:gap-1">
      <Checkbox
        aria-label={`${who} 고르기`}
        isSelected={s.picked.has(keyOf(target))}
        isDisabled={!target.sendable}
        onChange={() => s.toggleOne(target)}
        className="mt-0.5 max-sm:-ml-3 max-sm:-mr-2 max-sm:min-h-10 max-sm:min-w-10 max-sm:justify-center"
      />
      <div className="grid min-w-0 flex-1 gap-x-4 gap-y-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_11rem] md:items-center">
        <div className="min-w-0">
          {onOpenCompany && target.rowId ? (
            <button type="button" onClick={() => onOpenCompany(target.rowId)} className={cx("rounded text-left text-body-semibold text-text-primary max-sm:min-h-10", RING)}>
              {name}
            </button>
          ) : (
            <p className="text-body-semibold text-text-primary">{name}</p>
          )}
          <p className="text-body-2-regular text-text-secondary">
            {target.representative || "-"} 대표{source ? ` · ${source}` : ""}
          </p>
        </div>
        <div className="min-w-0 text-body-2-regular text-text-secondary">
          <p className="break-keep tabular-nums">
            <span className="max-sm:block">{displayPhone(target)}</span>
            <span className="max-sm:hidden"> · </span>
            <span className="max-sm:block">
              계약 {shortDate(target.contractDate) || "-"} · {target.statuses.join(", ") || "-"} · {target.manager || "-"}
            </span>
          </p>
          <EmailArea s={s} target={target} who={who} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
          {isRefunded(target) && <Pill tone="orange">환불 {shortDate(target.refundedAt)}</Pill>}
          {target.sendable ? <Pill tone="green">보낼 수 있음</Pill> : <Pill tone="gray">{whyNot(target.excludeReason)}</Pill>}
        </div>
      </div>
    </li>
  );
}
