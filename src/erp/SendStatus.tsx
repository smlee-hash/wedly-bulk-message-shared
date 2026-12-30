"use client";

// 발송 현황 — 새로 열어 되살린 발송도 여기서 본다. 모르는 값은 0으로 지어내지 않는다.

import { useState } from "react";
import { Button } from "@wedly/ui-shared/design/button";
import { ProgressBar } from "@wedly/ui-shared/design/progress";
import { timelineButton } from "../screen/history-helpers";
import {
  HEADLINE_DONE,
  HEADLINE_RUNNING,
  PROGRESS_LOADING_HEADLINE,
  alimtalkBadgeOf,
  emailSignalOf,
  failureReasonOf,
  progressHeadline,
  progressPercent,
  sendHeadline,
  signalWaitNotice,
} from "../screen/step3-helpers";
import type { Progress } from "../screen/useBulkState";
import { Confirm } from "./controls";
import { chatUsed, mailUsed, num, signalText, type Bulk } from "./labels";
import { BADGE_TONE, Hint, Notice, Panel, Pill, RING, Sheet } from "./parts";

/** 서울 시각 「10:12:03」. 이 화면에서 보낸 발송에만 값이 있다. */
function clock(at: Date): string {
  return at.toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function doneLines(progress: Progress, chat: boolean, mail: boolean): string[] {
  const chatLine = `${num(progress.chatTotal ?? progress.total)}명 중 ${num(progress.sent)}명에게 보냈습니다`;
  const mailLine = `${num(progress.emailTotal ?? progress.total)}명 중 ${num(progress.emailSent ?? 0)}명에게 보냈습니다`;
  if (chat && mail) return [`알림톡·채팅 ${chatLine}`, `이메일 ${mailLine}`];
  return [mail ? mailLine : chatLine];
}

export function SendStatus({ s, onRestart }: { s: Bulk; onRestart: () => void }) {
  const [resuming, setResuming] = useState(false);
  const progress = s.progress;
  const jobMail = progress?.channelEmail ?? mailUsed(s);
  const jobChat = progress?.channelChat ?? chatUsed(s);
  const stopped = Boolean(progress?.stopRequested);
  const head = jobMail ? sendHeadline(progress) : progressHeadline(progress?.status);
  // 중단을 눌렀어도 모두 나갔으면 끝난 발송이다 — 서버는 남은 사람이 0명인 통로만 「done」으로 적는다.
  const nothingLeft = (!jobChat || progress?.status === "done") && (!jobMail || progress?.emailStatus === "done");
  const state = !progress
    ? "loading"
    : stopped
      ? // 중단을 눌러도 서버가 처리 중인 한 사람이 끝날 때까지는 아직 멈춘 것이 아니다.
        s.sendRunning
        ? "stopping"
        : nothingLeft
          ? "done"
          : "stopped"
      : head === HEADLINE_RUNNING
        ? "running"
        : head === HEADLINE_DONE
          ? "done"
          : "broken";
  const titles =
    state === "loading" || !progress
      ? [PROGRESS_LOADING_HEADLINE]
      : state === "stopping"
        ? ["멈추는 중입니다"]
        : state === "stopped"
          ? ["발송을 멈췄습니다"]
          : state === "running"
            ? ["보내는 중입니다"]
            : state === "done"
              ? doneLines(progress, jobChat, jobMail)
              : ["발송이 멈췄습니다"];
  // 이메일을 멈췄거나 오류로 멈춘 작업도, 남은 사람(대기·회수·보내는 중)이 있으면 서버가 이어보내기를 받는다.
  // `canResume` 은 알림톡·채팅 쪽 상태만 본다.
  const resumable =
    !s.sendRunning && (s.canResume || (jobMail && (state === "stopped" || state === "broken") && s.remaining > 0));
  // 알림톡·채팅도 서버가 한 사람마다 중단 표식을 다시 읽으므로 이메일과 똑같이 멈출 수 있다.
  const canStop = Boolean(progress) && !stopped && s.sendRunning;
  const sent = jobChat ? "안내는" : "메일은";
  const waiting = jobMail ? signalWaitNotice(s.signalWaitMs).replace("도착·확인", "도착·열어 봄") : "";
  const resume = async () => {
    if (resuming) return;
    setResuming(true);
    try {
      await s.resume();
    } finally {
      setResuming(false);
    }
  };

  return (
    <Panel title="발송 현황" flat>
      {s.skipped && (
        <Notice tone="orange" title={`고른 사람 가운데 ${num(s.skipped.total)}명은 보내지 않았습니다`}>
          {s.skipped.text} — 발송 직전에 서버가 다시 확인해 뺀 분입니다.
        </Notice>
      )}
      {s.sendWarnings.length > 0 && (
        <Notice tone="orange" title="발송은 됐지만 알려 드릴 일이 있습니다">
          {s.sendWarnings.join(" · ")}
        </Notice>
      )}
      <Sheet className="flex flex-col gap-3">
        <div role="status" className="flex flex-col gap-1">
          {titles.map((title) => (
            <p key={title} className="break-keep text-title-2-semibold tabular-nums text-text-primary">
              {title}
            </p>
          ))}
        </div>
        {state === "done" && <Hint>보낸 기록에서 도착과 열어 본 것을 확인합니다.</Hint>}
        {resumable && <Hint>이어서 보내면 이미 받은 분은 자동으로 건너뜁니다.</Hint>}
        {(state === "stopped" || state === "stopping") && <Hint>아직 안 나간 {sent} 나가지 않습니다. 이미 나간 {sent} 되돌릴 수 없습니다.</Hint>}
        {state === "broken" && progress?.error && <Hint>멈춘 까닭: {progress.error}</Hint>}
        {progress && (
          <>
            <ProgressBar aria-label="발송 진행" size="lg" value={progressPercent(s.sendProgress)} />
            <div className="flex flex-wrap items-center gap-1.5">
              {jobChat && <Pill tone="green">보냄 {num(progress.sent)}</Pill>}
              {jobChat && <Pill tone="red">실패 {num(progress.failed)}</Pill>}
              {jobMail && <Pill tone="green">이메일 보냄 {num(progress.emailSent ?? 0)}</Pill>}
              {jobMail && <Pill tone="red">이메일 실패 {num(progress.emailFailed ?? 0)}</Pill>}
              <Pill>남음 {num(s.remaining)}</Pill>
              <span className="ml-auto text-body-2-regular tabular-nums text-text-secondary">
                {num(s.sendProgress.done)} / {num(s.sendProgress.total)}명
              </span>
            </div>
          </>
        )}
        {waiting && <Hint>{waiting}</Hint>}
        {s.sendStartedAt && (
          <Hint>
            보낸 사람 {s.myName || "-"} · 시작 {clock(s.sendStartedAt)}
            {s.sendFinishedAt ? ` · 끝 ${clock(s.sendFinishedAt)}` : ""}
          </Hint>
        )}
        {!s.skipped && s.blockedCount > 0 && <Hint>수신 거부 {num(s.blockedCount)}명은 서버에서 뺐습니다.</Hint>}
        {!s.skipped && s.sendOutOfScopeCount > 0 && <Hint>범위 밖 {num(s.sendOutOfScopeCount)}명은 서버에서 뺐습니다.</Hint>}
        <div className="flex flex-wrap gap-2">
          {canStop && (
            <Button variant="secondary" className="max-sm:h-10" onClick={() => s.setStopOpen(true)}>
              발송 중단
            </Button>
          )}
          {resumable && (
            <Button variant="secondary" className="max-sm:h-10" disabled={resuming} onClick={() => void resume()}>
              이어보내기
            </Button>
          )}
          {s.canRestart && (
            <Button variant="primary" className="max-sm:h-10" onClick={onRestart}>
              새 발송 시작
            </Button>
          )}
        </div>
        {s.canRestart && <Hint>이 화면만 처음으로 돌아갑니다. 방금 보낸 내용은 「보낸 기록」에 그대로 남습니다.</Hint>}
      </Sheet>
      {s.pollError && (
        <Notice tone="orange" title="진행 상황을 불러오지 못하고 있습니다">
          {s.pollError} 발송은 서버에서 계속되고 있을 수 있습니다. 이 화면을 그대로 두면 계속 다시 확인합니다.
        </Notice>
      )}
      {progress?.stalled && progress.status === "running" && (
        <Notice tone="orange" title="발송이 오래 멈춰 있습니다">
          3분 넘게 진행이 없습니다. 잠시 뒤에도 그대로면 화면을 새로 고쳐 다시 확인해 주십시오.
        </Notice>
      )}
      {s.alimtalkFailedCount > 0 && (
        <Notice tone="red" title={`알림톡이 ${num(s.alimtalkFailedCount)}명에게 가지 못했습니다`}>
          채널톡에는 안내가 남아 있습니다. 그분들께는 담당자가 직접 연락해 주십시오.
        </Notice>
      )}
      {progress && (progress.recipients ?? []).length > 0 && <Recipients s={s} progress={progress} chat={jobChat} mail={jobMail} />}
      <Confirm
        open={s.stopOpen}
        title="발송을 중단할까요?"
        yes="발송 중단"
        no="계속 보내기"
        danger
        busy={s.stopping}
        onClose={() => s.setStopOpen(false)}
        onYes={s.stopJob}
      >
        이미 나간 {sent} 되돌릴 수 없습니다. 지금까지 나간 {num(s.sendProgress.done)}명분은 그대로 갑니다. 남은 {num(s.remaining)}명에게는 보내지 않습니다.
      </Confirm>
    </Panel>
  );
}

const TH = "whitespace-nowrap bg-background-secondary-default px-3 py-2 text-left font-medium text-text-secondary";
const TD = "px-3 py-2.5 text-body-regular text-text-primary";

function Recipients({ s, progress, chat, mail }: { s: Bulk; progress: Progress; chat: boolean; mail: boolean }) {
  const rows = progress.recipients;
  const timeline = mail && rows.some((row) => Boolean(row.id));
  return (
    <>
      {mail && <Hint className="px-1">이메일 신호: 열어 봄은 메일 안의 첨부·단추·「브라우저에서 보기」를 누른 것, 도착은 받는 서버까지 간 것, 보냄은 발송 업체가 받은 것, 반송·수신거부는 못 간 것입니다.</Hint>}
      {progress.total > rows.length && (
        <Hint className="px-1">
          받는 분 {num(progress.total)}명 가운데 앞 {num(rows.length)}명만 보여 드립니다.
        </Hint>
      )}
      <div className="thin-scroll min-w-0 overflow-x-auto rounded-2lg border border-border-table bg-background-inner-default">
        <table aria-label="받는 사람별 결과" className="w-full min-w-[560px] border-collapse">
          <thead className="text-body-2-medium">
            <tr>
              <th scope="col" className={`sticky left-0 z-10 ${TH}`}>회사명</th>
              <th scope="col" className={TH}>대표명</th>
              {chat && <th scope="col" className={TH}>연락처</th>}
              {chat && <th scope="col" className={TH}>알림 상태</th>}
              {mail && <th scope="col" className={TH}>이메일</th>}
              {mail && <th scope="col" className={TH}>이메일 신호</th>}
              {timeline && <th scope="col" className={TH}>기록</th>}
              <th scope="col" className={TH}>실패한 이유</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const badge = alimtalkBadgeOf(row.alimtalkStatus, row.viewedAt, row.status);
              const signal = emailSignalOf(row);
              const record = timelineButton(row.eventCount);
              return (
                <tr key={`${row.phone}-${index}`} className="border-t border-separator-border">
                  <td className={`sticky left-0 z-[1] bg-background-inner-default ${TD}`}>
                    <div className="max-w-[160px] truncate" title={row.companyName || undefined}>
                      {row.companyName || "-"}
                    </div>
                  </td>
                  <td className={`whitespace-nowrap ${TD}`}>{row.representative || "-"}</td>
                  {chat && <td className={`whitespace-nowrap tabular-nums ${TD}`}>{row.phone || "-"}</td>}
                  {chat && (
                    <td className={`whitespace-nowrap ${TD}`}>
                      <Pill tone={BADGE_TONE[badge.variant] ?? "gray"}>{signalText(badge.label)}</Pill>
                    </td>
                  )}
                  {mail && (
                    <td className={`min-w-[200px] break-all ${TD}`}>
                      {row.email || "-"}
                      {row.emailSource === "manual" && <Pill className="ml-1.5">직접 입력</Pill>}
                    </td>
                  )}
                  {mail && (
                    <td className={`whitespace-nowrap ${TD}`}>{signal ? <Pill tone={BADGE_TONE[signal.variant] ?? "gray"}>{signalText(signal.label)}</Pill> : "-"}</td>
                  )}
                  {timeline && (
                    <td className={`whitespace-nowrap ${TD}`}>
                      {!record.enabled ? (
                        <span className="text-text-secondary">{record.label}</span>
                      ) : !row.id ? (
                        "-"
                      ) : (
                        <button type="button" onClick={() => s.openSendTimeline(row)} className={`min-h-8 rounded underline max-sm:min-h-10 ${RING}`}>
                          {record.label}
                        </button>
                      )}
                    </td>
                  )}
                  <td className={`min-w-[180px] max-w-[320px] break-keep ${TD}`}>{failureReasonOf(row)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
