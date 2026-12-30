"use client";

// 보낸 기록의 상세 두 가지 — 발송 한 건의 받은 분들, 업체 한 곳이 받은 안내들.
// 읽기에 실패하면 「없음」 글을 보이지 않는다(실패 안내는 History 가 띄운다).

import { useState, type ReactNode } from "react";
import { Inbox } from "lucide-react";
import { Button } from "@wedly/ui-shared/design/button";
import { cx } from "@wedly/ui-shared/design/cx";
import {
  MAIL_MISSING_NOTE,
  companyItemMailEnabled,
  companyJumpKey,
  companyMetaLine,
  emailSourceLabel,
  jobMetaLine,
  lastSignalAt,
  rowSignalBadge,
  timelineButton,
  type HistoryBadge,
  type HistoryCompanyItem,
  type HistoryJobRecipient,
} from "../screen/history-helpers";
import { channelText, dash, num, signalText, when, type Bulk } from "./labels";
import { BADGE_TONE, Empty, Hint, Pill, RING, Sheet } from "./parts";
import { CardList, CardRow, DataTable, ROW, TD, TD_NOWRAP, Waiting } from "./table";

function Signal({ badge }: { badge: HistoryBadge | null }) {
  if (!badge) return <span className="text-text-secondary">-</span>;
  return <Pill tone={BADGE_TONE[badge.variant] ?? "gray"}>{signalText(badge.label)}</Pill>;
}

function DetailHead({ title, meta, right }: { title: string; meta: string; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2-5xl border border-border-card bg-background-inner-default px-4 py-3">
      <div className="min-w-0">
        <h3 className="break-keep text-headline-semibold text-text-primary">{title || "-"}</h3>
        <p className="mt-0.5 break-words text-body-2-regular text-text-secondary">{meta}</p>
      </div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

const JOB_HEAD = [
  { name: "회사명" },
  { name: "대표명" },
  { name: "연락처" },
  { name: "이메일" },
  { name: "신호" },
  { name: "마지막 신호" },
  { name: "서식 보기 · 기록 · 이 회사의 다른 발송", hidden: true },
] as const;

export function JobDetail({ s, openCompany }: { s: Bulk; openCompany: (key: string) => void }) {
  const job = s.historyJob;
  const rows = s.historyJobRecipients;
  if (!job) return null;

  const actions = (r: HistoryJobRecipient) => {
    const record = timelineButton(r.eventCount);
    const jump = companyJumpKey(r);
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="xs" variant="secondary" className="max-sm:h-10" disabled={!r.hasMail} onClick={() => s.openHistoryMail(r)}>
          서식 보기
        </Button>
        {record.enabled ? (
          <Button size="xs" variant="ghost" className="max-sm:h-10" disabled={!r.id} onClick={() => s.openHistoryTimeline(r)}>
            {record.label}
          </Button>
        ) : (
          <span className="px-1 text-body-2-regular text-text-secondary">{record.label}</span>
        )}
        <Button size="xs" variant="ghost" className="max-sm:h-10" disabled={!jump} onClick={() => openCompany(jump)}>
          이 회사의 다른 발송 ›
        </Button>
      </div>
    );
  };

  return (
    <>
      <DetailHead title={job.title} meta={jobMetaLine(job)} />
      {rows.length === 0 ? (
        s.historyError ? null : s.historyLoading ? (
          <Waiting />
        ) : (
          <Sheet className="border border-border-card">
            <Empty icon={Inbox} title="보여 줄 수신자가 없어요" text="이 발송에 남아 있는 수신자 기록이 없습니다." />
          </Sheet>
        )
      ) : (
        <>
          <DataTable label="받은 분" head={JOB_HEAD}>
            {rows.map((r, index) => (
              <tr key={r.id || `${r.phone}-${index}`} className={ROW}>
                <td className={cx(TD, "break-keep")}>{r.companyName || "-"}</td>
                <td className={TD_NOWRAP}>{r.representative || "-"}</td>
                <td className={TD_NOWRAP}>{r.phone || "-"}</td>
                <td className={cx(TD, "break-all")}>{r.email || "-"}</td>
                <td className={TD_NOWRAP}><Signal badge={rowSignalBadge(r)} /></td>
                <td className={TD_NOWRAP}>{when(lastSignalAt(r))}</td>
                <td className={TD}>{actions(r)}</td>
              </tr>
            ))}
          </DataTable>
          <CardList label="받은 분">
            {rows.map((r, index) => (
              <CardRow
                key={r.id || `${r.phone}-${index}`}
                name={r.companyName || "-"}
                sub={[r.representative, r.phone, r.email, when(lastSignalAt(r))].filter((part) => part && part !== "-").join(" · ")}
                value={<Signal badge={rowSignalBadge(r)} />}
              >
                {actions(r)}
              </CardRow>
            ))}
          </CardList>
        </>
      )}
      <Hint>{MAIL_MISSING_NOTE} 「이 회사의 다른 발송」은 그 회사가 받은 모든 안내를 바로 엽니다.</Hint>
    </>
  );
}

const COMPANY_HEAD = [
  { name: "받은 시각" },
  { name: "채널" },
  { name: "제목 / 안내" },
  { name: "보낸 사람" },
  { name: "신호" },
  { name: "주소 출처" },
  { name: "서식 보기", hidden: true },
] as const;

export function CompanyDetail({ s, onOpenCompany }: { s: Bulk; onOpenCompany?: (rowId: string) => void }) {
  const company = s.historyCompany;
  const [opened, setOpened] = useState("");
  if (!company) return s.historyError ? null : <Waiting />;
  const items = company.items;
  const rowId = company.sourceRowId;

  const title = (item: HistoryCompanyItem, key: string) => (
    <button
      type="button"
      aria-expanded={opened === key}
      onClick={() => setOpened((now) => (now === key ? "" : key))}
      className={cx("rounded break-keep text-left max-sm:min-h-10", RING)}
    >
      <span className={opened === key ? "block" : "line-clamp-2"}>{item.title || "-"}</span>
    </button>
  );
  const mailButton = (item: HistoryCompanyItem) => (
    <Button size="xs" variant="secondary" className="max-sm:h-10" disabled={!companyItemMailEnabled(item)} onClick={() => s.openHistoryCompanyMail(item)}>
      서식 보기
    </Button>
  );

  return (
    <>
      <DetailHead
        title={company.companyName}
        meta={companyMetaLine(company)}
        right={
          <>
            <Pill tone="blue">받은 안내 {num(items.length)}건</Pill>
            <Signal badge={rowSignalBadge(items[0] ?? {})} />
            {onOpenCompany && rowId && (
              <Button size="small" variant="secondary" className="max-sm:h-10" onClick={() => onOpenCompany(rowId)}>
                업체 상세 열기
              </Button>
            )}
          </>
        }
      />
      {items.length === 0 ? (
        <Sheet className="border border-border-card">
          <Empty icon={Inbox} title="받은 안내가 없어요" text="이 회사에 보낸 안내 기록이 아직 없습니다." />
        </Sheet>
      ) : (
        <>
          <DataTable label="받은 안내" head={COMPANY_HEAD}>
            {items.map((item, index) => (
              <tr key={`${item.jobId}-${index}`} className={ROW}>
                <td className={TD_NOWRAP}>{when(item.createdAt)}</td>
                <td className={TD_NOWRAP}>{channelText(item.channel)}</td>
                <td className={cx(TD, "min-w-48 max-w-80")}>{title(item, `t-${item.jobId}-${index}`)}</td>
                <td className={TD_NOWRAP}>{item.senderName || "-"}</td>
                <td className={TD_NOWRAP}><Signal badge={rowSignalBadge(item)} /></td>
                <td className={TD_NOWRAP}>{dash(emailSourceLabel(item.emailSource, item.channel))}</td>
                <td className={TD_NOWRAP}>{mailButton(item)}</td>
              </tr>
            ))}
          </DataTable>
          <CardList label="받은 안내">
            {items.map((item, index) => (
              <CardRow
                key={`${item.jobId}-${index}`}
                name={item.title || "-"}
                sub={[when(item.createdAt), channelText(item.channel), item.senderName, dash(emailSourceLabel(item.emailSource, item.channel))]
                  .filter((part) => part && part !== "-")
                  .join(" · ")}
                value={<Signal badge={rowSignalBadge(item)} />}
              >
                {mailButton(item)}
              </CardRow>
            ))}
          </CardList>
        </>
      )}
      <Hint>{MAIL_MISSING_NOTE} 이메일 서식은 90일 뒤 지워지지만 제목·보낸 시각·신호는 남습니다.</Hint>
      <Hint>
        {company.bizNo
          ? `사업자번호 ${company.bizNo} 로 묶은 이력입니다.`
          : company.sourceRowId
            ? "자료의 줄 번호로 묶은 이력입니다(사업자번호가 없는 회사)."
            : "연락처·이메일로 묶은 이력입니다(사업자번호·줄 번호가 없는 회사)."}
      </Hint>
    </>
  );
}
