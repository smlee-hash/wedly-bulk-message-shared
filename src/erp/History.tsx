"use client";

// 보낸 기록 — 읽기만 한다. 여기서 무엇을 눌러도 발송이 일어나지 않는다.
// 읽기에 실패하면 「없음」이나 0건으로 보이지 않고, 실패 안내와 다시 시도만 보인다.

import type { MutableRefObject } from "react";
import { ChevronLeft, Inbox } from "lucide-react";
import { Button } from "@wedly/ui-shared/design/button";
import { cx } from "@wedly/ui-shared/design/cx";
import { SearchField } from "@wedly/ui-shared/design/search-field";
import {
  HISTORY_SEARCH_PLACEHOLDER,
  filterJobs,
  historyCountLine,
  historyEmptyText,
  signalBadge,
  type HistoryCompanyRow,
  type HistoryJobRow,
} from "../screen/history-helpers";
import { Choice } from "./controls";
import { CompanyDetail, JobDetail } from "./HistoryDetail";
import { MailDialog } from "./HistoryDialogs";
import { MAIL_OPENED_NOTE, channelText, num, signalText, when, type Bulk } from "./labels";
import { Empty, Hint, Notice, Sheet } from "./parts";
import { CELL_BUTTON, CardList, CardRow, DataTable, ROW_OPEN, TD, TD_NOWRAP, TD_NUM, Waiting } from "./table";

const MODES = [
  { id: "jobs", label: "보낸 일별" },
  { id: "companies", label: "업체별" },
] as const;

const JOB_HEAD = [
  { name: "보낸 때" },
  { name: "보낸 사람" },
  { name: "채널" },
  { name: "안내" },
  { name: "받는 사람", right: true },
  { name: "도착", right: true },
  { name: "확인", right: true },
  { name: "열어 봄", right: true },
  { name: "반송·거부", right: true },
] as const;

const COMPANY_HEAD = [
  { name: "회사명" },
  { name: "대표명" },
  { name: "연락처" },
  { name: "이메일" },
  { name: "받은 안내" },
  { name: "마지막 수신" },
  { name: "마지막 신호" },
] as const;

/** 숫자 칸 — 그 길로 안 보냈으면 0이 아니라 「-」. 「확인」은 알림톡·채팅, 「열어 봄」은 이메일 숫자다. */
function countsOf(job: HistoryJobRow) {
  const mail = job.channel === "email" || job.channel === "both";
  const chat = job.channel === "chat" || job.channel === "both";
  const cell = (value: number, shown: boolean) => (shown ? num(value) : "-");
  return {
    delivered: cell(job.delivered, mail),
    confirmed: cell(job.chatViewed, chat),
    opened: cell(job.viewed, mail),
    bounced: cell(job.bounced, mail),
  };
}

function Jobs({ s, rows }: { s: Bulk; rows: readonly HistoryJobRow[] }) {
  return (
    <>
      <DataTable label="보낸 일별 기록" head={JOB_HEAD}>
        {rows.map((job) => {
          const counts = countsOf(job);
          return (
            <tr key={job.id} className={ROW_OPEN} onClick={() => void s.openHistoryJob(job)}>
              <td className={TD_NOWRAP}>
                <button type="button" className={CELL_BUTTON}>{when(job.createdAt)}</button>
              </td>
              <td className={TD_NOWRAP}>{job.senderName || "-"}</td>
              <td className={TD_NOWRAP}>{channelText(job.channel)}</td>
              <td className={cx(TD, "min-w-40 break-keep")}>{job.title || "-"}</td>
              <td className={TD_NUM}>{num(job.total)}</td>
              <td className={TD_NUM}>{counts.delivered}</td>
              <td className={TD_NUM}>{counts.confirmed}</td>
              <td className={TD_NUM}>{counts.opened}</td>
              <td className={TD_NUM}>{counts.bounced}</td>
            </tr>
          );
        })}
      </DataTable>
      <CardList label="보낸 일별 기록">
        {rows.map((job) => (
          <CardRow
            key={job.id}
            name={job.title || "-"}
            sub={`${when(job.createdAt)} · ${job.senderName || "-"} · ${channelText(job.channel)} · 도착 ${countsOf(job).delivered}`}
            value={`${num(job.total)}명`}
            onOpen={() => void s.openHistoryJob(job)}
          />
        ))}
      </CardList>
      <Hint>줄을 누르면 받은 분별 신호가 열립니다. 「도착·열어 봄·반송」은 이메일, 「확인」은 알림톡·채팅 숫자이고, 안 쓴 길은 「-」로 둡니다. {MAIL_OPENED_NOTE}</Hint>
    </>
  );
}

function Companies({ rows, onPick, onOpenCompany }: {
  rows: readonly HistoryCompanyRow[];
  onPick: (key: string) => void;
  onOpenCompany?: (rowId: string) => void;
}) {
  // 줄을 누르면 업체 상세가 열린다. 고객 자료와 이어지지 않은 기록은 받은 안내를 연다.
  const open = (company: HistoryCompanyRow) => {
    if (onOpenCompany && company.sourceRowId) onOpenCompany(company.sourceRowId);
    else onPick(company.key);
  };
  return (
    <>
      <DataTable label="업체별 기록" head={COMPANY_HEAD}>
        {rows.map((company) => (
          <tr key={company.key} className={ROW_OPEN} onClick={() => open(company)}>
            <td className={cx(TD, "break-keep")}>
              <button type="button" className={CELL_BUTTON}>{company.companyName || "-"}</button>
            </td>
            <td className={TD_NOWRAP}>{company.representative || "-"}</td>
            <td className={TD_NOWRAP}>{company.phone || "-"}</td>
            <td className={cx(TD, "break-all")}>{company.email || "-"}</td>
            <td className={TD_NOWRAP}>
              <Button
                variant="secondary"
                size="xs"
                aria-label={`${company.companyName || "이 업체"} 받은 안내 ${num(company.count)}건 보기`}
                onClick={(event) => {
                  event.stopPropagation();
                  onPick(company.key);
                }}
              >
                {num(company.count)}건
              </Button>
            </td>
            <td className={TD_NOWRAP}>{when(company.lastReceivedAt)}</td>
            <td className={TD_NOWRAP}>{signalText(signalBadge(company.lastSignal)?.label ?? "-")}</td>
          </tr>
        ))}
      </DataTable>
      <CardList label="업체별 기록">
        {rows.map((company) => (
          <CardRow
            key={company.key}
            name={company.companyName || "-"}
            sub={`받은 안내 ${num(company.count)}건 · ${signalText(signalBadge(company.lastSignal)?.label ?? "-")}`}
            value={when(company.lastReceivedAt)}
            onOpen={() => open(company)}
          >
            <Button variant="secondary" size="xs" className="max-sm:h-10" onClick={() => onPick(company.key)}>
              받은 안내 {num(company.count)}건 보기
            </Button>
          </CardRow>
        ))}
      </CardList>
      <Hint>사업자번호가 같으면 한 업체로 묶고, 없으면 연락처나 이메일로 묶습니다. 연락처·이메일은 가려서 보여 드립니다.</Hint>
    </>
  );
}

export function History({ s, companyKey, onOpenCompany }: {
  s: Bulk;
  /** 마지막에 연 업체 — 읽기에 실패했을 때 다시 여는 데 쓴다. */
  companyKey: MutableRefObject<string>;
  onOpenCompany?: (rowId: string) => void;
}) {
  const view = s.historyView;
  const mode = s.historyMode;
  const q = s.historyQ;
  const jobs = s.historyLoadedQ === q ? s.historyJobs : filterJobs(s.historyJobs, q);
  const count = mode === "companies" ? s.historyCompanies.length : jobs.length;
  const failed = Boolean(s.historyError);
  // 이 보기·이 검색어의 답을 아직 못 받았으면 「없음」 대신 기다리는 모습을 보인다.
  const pending = s.historyLoading || s.historyLoadedMode !== mode || s.historyLoadedQ !== q;
  const empty = historyEmptyText(mode, q);

  const openCompany = (key: string) => {
    companyKey.current = key;
    void s.openHistoryCompany(key);
  };
  const retry = () => {
    if (view !== "company") {
      void s.retryHistory();
    } else if (companyKey.current) {
      void s.openHistoryCompany(companyKey.current);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {view === "list" ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Choice label="기록 보기" value={mode} options={MODES} onPick={s.setHistoryMode} />
          <SearchField
            aria-label="보낸 기록 찾기"
            placeholder={HISTORY_SEARCH_PLACEHOLDER}
            size="small"
            clearLabel="검색어 지우기"
            value={q}
            onChange={s.setHistoryQ}
            className="min-w-0 flex-1 basis-72"
            fieldClassName="max-sm:h-10"
          />
          <span aria-live="polite" className="text-body-2-regular tabular-nums text-text-secondary">
            {!failed && !pending ? historyCountLine(mode, count, q) : ""}
          </span>
        </div>
      ) : (
        <Button variant="ghost" size="small" leadingIcon={ChevronLeft} className="self-start max-sm:h-10" onClick={s.closeHistoryDetail}>
          {view === "job" ? "발송 목록으로" : "업체 목록으로"}
        </Button>
      )}

      {failed && (
        <Notice
          tone="red"
          title="기록을 불러오지 못했어요"
          right={
            <Button size="small" variant="secondary" className="max-sm:h-10" onClick={retry}>
              다시 시도
            </Button>
          }
        >
          {s.historyError}
        </Notice>
      )}

      {view === "list" &&
        (count === 0 ? (
          failed ? null : pending ? (
            <Waiting />
          ) : (
            <Sheet className="border border-border-card">
              <Empty icon={Inbox} title={empty.title} text={empty.hint} />
            </Sheet>
          )
        ) : mode === "jobs" ? (
          <Jobs s={s} rows={jobs} />
        ) : (
          <Companies rows={s.historyCompanies} onPick={openCompany} onOpenCompany={onOpenCompany} />
        ))}

      {view === "job" && <JobDetail s={s} openCompany={openCompany} />}
      {view === "company" && <CompanyDetail s={s} onOpenCompany={onOpenCompany} />}

      <MailDialog mail={s.historyMail} onClose={s.closeHistoryMail} onRetry={s.retryHistoryMail} />
    </div>
  );
}
