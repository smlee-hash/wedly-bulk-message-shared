"use client";

// 3단계 — 보내기 전 확인. 발송은 여기의 확인 창 「N명에게 보내기」를 눌렀을 때만 부른다.

import { Check, Send, X } from "lucide-react";
import { Button } from "@wedly/ui-shared/design/button";
import { substituteVars } from "../rules";
import { MAX_RECIPIENTS } from "../screen/limits";
import { LOADING_TARGETS_HINT } from "../screen/step1-helpers";
import { EMAIL_SUBJECT_CHIP } from "../screen/step2-helpers";
import { estimateCost } from "../screen/step3-helpers";
import { keyOf, type Target } from "../screen/useBulkState";
import { Confirm, PickMenu } from "./controls";
import { chatUsed, checkText, mailUsed, num, shownMail, withObjectParticle, type Bulk, type ComposeMemory } from "./labels";
import { Bubble, Foot, Hint, Line, Notice, Panel, RING, Sheet } from "./parts";

const NO_MAIL_PEOPLE = "이메일을 받을 수 있는 분이 없습니다.";

/** 보내기 단추가 잠긴 까닭 — 잠금은 `sendReady`(지금 화면과 같은 판정)와 「이메일만인데 받을 분 0명」이 정한다. */
function blockedWhy(s: Bulk): string {
  if (s.loadingTargets) return LOADING_TARGETS_HINT;
  if (s.tooMany) return `한 번에 ${num(MAX_RECIPIENTS)}명까지 보낼 수 있습니다.`;
  if (chatUsed(s) && !s.noticeCategory.trim()) return "「안내 내용」을 골라 주세요.";
  if (!chatUsed(s) && s.pickedTotals.email === 0) return NO_MAIL_PEOPLE;
  if (mailUsed(s) && s.emailChecksFailed > 0) return `점검에서 안 된 것 ${num(s.emailChecksFailed)}개를 고치면 보낼 수 있습니다.`;
  return "받을 분을 다시 확인해 주세요.";
}

export function Step3({ s, memory, chatReach }: { s: Bulk; memory: ComposeMemory; chatReach: (target: Target) => boolean }) {
  const chatOn = chatUsed(s);
  const mailOn = mailUsed(s);
  const total = s.selectedCount;
  // 이메일만 보낼 때는 고른 사람이 아니라 이메일을 받을 수 있는 사람이 받는 인원이다.
  const people = chatOn ? total : s.pickedTotals.email;
  const ready = s.sendReady && (chatOn || people > 0);
  const talkCount = chatOn ? s.selected.filter(chatReach).length : 0;
  const mailCount = mailOn ? s.pickedTotals.email : 0;
  const cost = estimateCost(talkCount, s.pricing);
  const category = s.noticeCategory.trim();
  const sender = `WEDLY ${s.myName || "담당자"}`;
  const replyMail = s.myEmail ? `보낸 담당자 메일(${s.myEmail})로 옵니다` : "보낸 담당자 메일로 옵니다";
  const refunded = s.refundedInSelection;

  return (
    <>
      {s.tooMany && (
        <Notice tone="red" title={`한 번에 ${num(MAX_RECIPIENTS)}명까지만 보낼 수 있습니다`}>
          지금 고른 사람이 {num(total)}명입니다. 1단계로 돌아가 {num(total - MAX_RECIPIENTS)}명을 빼 주십시오.
        </Notice>
      )}
      {refunded && (
        <Notice
          tone="orange"
          title={`환불 고객 ${num(refunded.count)}명이 포함돼 있습니다`}
          right={
            <Button size="small" variant="secondary" className="max-sm:h-10" onClick={() => s.goStep(1)}>
              고객 다시 고르기
            </Button>
          }
        >
          보내도 되는지 확인해 주십시오.{refunded.text ? ` (${refunded.text})` : ""}
        </Notice>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Panel title="보내기 전에 확인" flat>
          <Sheet className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-body-2-regular text-text-secondary">안내 내용</span>
              <PickMenu
                label="안내 내용"
                empty="골라 주세요"
                value={s.noticeCategory}
                options={s.noticeCategoryOptions.map((option) => ({ id: option.value, label: option.label }))}
                onPick={s.setNoticeCategory}
              />
            </div>
            <dl className="divide-y divide-separator-border">
              <Line name="받는 사람">{num(people)}명</Line>
              <Line name="보내는 이름">
                {chatOn ? "위들리 공식 채널" : sender}
                {chatOn && mailOn ? ` · 이메일은 ${sender}` : ""}
              </Line>
              <Line name="고객이 받는 방법">{!mailOn ? "카카오톡 알림 뒤 채팅방" : !chatOn ? "이메일" : "카카오톡 알림과 이메일"}</Line>
              <Line name="답장이 오면">
                {chatOn ? "보낸 담당자에게 자동 배정" : replyMail}
                {chatOn && mailOn ? ` · 이메일 답장은 ${replyMail}` : ""}
              </Line>
              {mailOn && (
                <Line name="이메일 제목">
                  {EMAIL_SUBJECT_CHIP} {shownMail(s).subject || "-"}
                </Line>
              )}
              {mailOn && (
                <Line name="첨부파일">
                  <span className="break-all">{s.emailAttachments.length ? s.emailAttachments.map((file) => file.fileName).join(", ") : "없음"}</span>
                </Line>
              )}
              {chatOn && (
                <Line name="알림톡 비용">
                  {num(talkCount)}명 × {num(s.pricing.alimtalkWon)}원 = {num(cost.alimtalk)}원
                </Line>
              )}
              {mailOn && <Line name="이메일 비용">{num(mailCount)}명, 0원</Line>}
              <Line name="예상 비용 합계">{num(cost.alimtalk)}원 (부가세 별도)</Line>
            </dl>
            {chatOn && (
              <Hint>
                도착한 건만 요금이 듭니다. 번호가 저장된 일부 고객은 문자 요금이 건당 최대 {num(s.pricing.smsMaxWon)}원 더 들 수 있습니다. 알림톡이 실패해도 문자로 대신 보내지 않습니다.
              </Hint>
            )}
          </Sheet>
          {mailOn && (
            <Sheet className="flex flex-col gap-2">
              <p className="text-body-semibold text-text-primary">이메일 보내기 전 점검 {s.emailChecks.length}가지</p>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {s.emailChecks.map((item) => {
                  const text = checkText(item.label, s.emailAttachments.length > 0);
                  return (
                    <li key={item.label} className="flex items-start gap-1.5 break-keep text-body-2-regular text-text-primary">
                      {item.ok ? (
                        <Check aria-hidden className="size-4 shrink-0 text-status-positive-text" />
                      ) : (
                        <X aria-hidden className="size-4 shrink-0 text-status-negative-text" />
                      )}
                      <span className="min-w-0">
                        {item.ok ? <span className="sr-only">통과 </span> : <span className="text-body-2-semibold text-status-negative-text">안 됨 </span>}
                        {text}
                        {!item.ok && text !== item.label && <span className="block text-text-secondary">{item.label}</span>}
                        {item.warn && item.note && <span className="block text-status-orange-text">{item.note}</span>}
                        {!item.ok && (
                          <button type="button" onClick={() => s.goStep(item.goStep)} className={`block min-h-6 rounded text-body-2-semibold text-text-primary underline max-sm:min-h-10 ${RING}`}>
                            {item.goStep === 1 ? "1단계에서 고치기" : "2단계에서 고치기"}
                          </button>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Sheet>
          )}
        </Panel>
        <Panel title="고객이 받는 모습" flat>
          <Preview s={s} who={memory.who} />
        </Panel>
      </div>
      <Foot>
        <span className="mr-auto min-w-0 break-keep text-body-2-regular text-text-secondary">보낸 뒤에는 취소할 수 없습니다. 이미 받은 분은 자동으로 건너뜁니다.</span>
        {!ready && <span className="break-keep text-body-2-medium text-status-orange-text">{blockedWhy(s)}</span>}
        <Button variant="secondary" className="max-sm:h-10" onClick={() => s.goStep(2)}>
          이전 단계
        </Button>
        <Button variant="primary" leadingIcon={Send} className="max-sm:h-10" disabled={!ready || s.sending} onClick={() => s.setConfirmOpen(true)}>
          {num(people)}명에게 발송하기
        </Button>
      </Foot>
      <Confirm
        open={s.confirmOpen}
        title="정말 보낼까요?"
        yes={`${num(people)}명에게 보내기`}
        busy={s.sending}
        blocked={!ready}
        onClose={() => s.setConfirmOpen(false)}
        onYes={s.send}
      >
        {num(people)}명에게 {withObjectParticle(category || "안내")} 보냅니다. 예상 비용은 {num(cost.alimtalk)}원이고 부가세는 따로입니다. 보낸 뒤에는 되돌릴 수 없습니다.
      </Confirm>
    </>
  );
}

function Preview({ s, who }: { s: Bulk; who: string }) {
  const person = s.selected.find((target) => keyOf(target) === who) ?? s.selected[0] ?? null;
  const named = (text: string) => (person ? substituteVars(text, { representative: person.representative, company: person.companyName }) : text);
  if (chatUsed(s)) {
    return (
      <Bubble from="위들리 채팅" head="새 안내가 도착했습니다">
        {named(s.composedText)}
      </Bubble>
    );
  }
  const mail = shownMail(s);
  return (
    <Sheet>
      <p className="break-keep text-body-semibold text-text-primary">
        {EMAIL_SUBJECT_CHIP} {mail.subject || "-"}
      </p>
      <p className="mt-2 whitespace-pre-line break-keep text-body-regular text-text-primary">{named(mail.text)}</p>
      <p className="mt-3 border-t border-separator-border pt-2 text-body-2-regular text-text-secondary">메일 수신 설정 바꾸기</p>
    </Sheet>
  );
}
