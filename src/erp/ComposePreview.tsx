"use client";

// 2단계 오른쪽 — 「고객이 받는 모습」과 빈칸 채우기·직접 고치기·시험 발송·자동 점검.
// 이 파일은 발송을 부르지 않는다(시험 발송은 내 번호·내 메일로만).

import { Fragment, useEffect, useState, type ReactNode } from "react";
import { Check, FileText, Pencil } from "lucide-react";
import { Button } from "@wedly/ui-shared/design/button";
import { Input } from "@wedly/ui-shared/design/input";
import { Skeleton } from "@wedly/ui-shared/design/skeleton";
import { Textarea } from "@wedly/ui-shared/design/textarea";
import { toast } from "@wedly/ui-shared/design/toast";
import { substituteVars } from "../rules";
import { TEST_SEND_CAP_PARTNER, TEST_SEND_CAP_STAFF } from "../screen/limits";
import {
  EMAIL_FROM_ADDRESS,
  EMAIL_SUBJECT_CHIP,
  FILL_MAX_LEN,
  TEST_SEND_WAIT_HINT,
  applyPreviewExamples,
  clampFillValue,
  composedLengthNotice,
  needsFillLabel,
} from "../screen/step2-helpers";
import { keyOf } from "../screen/useBulkState";
import { Choice, PickMenu } from "./controls";
import { MailBodyEditor } from "./EmailPanel";
import { MAIL_TEST_NOTE, adWordsOf, blanksOf, chatUsed, mailUsed, shownMail, testLimitMessage, withObjectParticle, type Bulk, type ComposeMemory } from "./labels";
import { MailFrame } from "./MailFrame";
import { Bubble, Empty, Hint, Notice, Panel, Sheet, Tile } from "./parts";

const DEVICES = [
  { id: "desktop", label: "컴퓨터" },
  { id: "mobile", label: "휴대폰" },
] as const;

/** [확인 필요 …] 표식은 눈에 띄게 바탕색을 둔다. */
function marked(text: string): ReactNode {
  return text.split(/(\[확인 필요[^\]]*\])/g).map((piece, index) =>
    piece.startsWith("[확인 필요") ? (
      <mark key={index} className="rounded bg-status-yellow-background px-1 text-text-primary">
        {piece}
      </mark>
    ) : (
      <Fragment key={index}>{piece}</Fragment>
    ),
  );
}

function FillRow({ marker, draft, onDraft, onApply }: { marker: string; draft: string; onDraft: (value: string) => void; onApply: (value: string) => void }) {
  const label = needsFillLabel(marker);
  const apply = () => {
    const value = draft.trim();
    if (!value) {
      toast.error(`${withObjectParticle(label)} 넣어 주세요.`);
      return;
    }
    onApply(clampFillValue(value));
  };
  return (
    <div className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <Input
          label={`[확인 필요] ${label}`}
          placeholder={/기한|날짜|요일/.test(label) ? "예: 1월 8일까지" : undefined}
          maxLength={FILL_MAX_LEN}
          value={draft}
          onChange={onDraft}
        />
      </div>
      <Button variant="secondary" className="shrink-0 max-sm:h-10" onClick={apply}>
        채우기
      </Button>
    </div>
  );
}

export function ComposePreview({ s, memory }: { s: Bulk; memory: ComposeMemory }) {
  const chatOn = chatUsed(s);
  const mailOn = mailUsed(s);
  const [mailEditing, setMailEditing] = useState(false);
  const person = s.selected.find((target) => keyOf(target) === memory.who) ?? s.selected[0] ?? null;
  const personKey = person ? keyOf(person) : "";

  // 이메일 미리보기도 같은 사람 기준으로 그리게 한다(서버가 이름을 채워 그린다).
  const { setPreviewReal, setPreviewIdx, emailPreviewTargets } = s;
  useEffect(() => {
    if (!mailOn) return;
    const index = emailPreviewTargets.findIndex((target) => keyOf(target) === personKey);
    setPreviewReal(index >= 0);
    if (index >= 0) setPreviewIdx(index);
  }, [mailOn, personKey, emailPreviewTargets, setPreviewReal, setPreviewIdx]);

  const mailReady = Boolean(s.emailBody);
  const mail = shownMail(s);
  const made = (chatOn && s.converted) || (mailOn && mailReady);
  const streaming = chatOn && s.converting && s.streamHasChunk;
  const busy = (chatOn && s.converting) || (mailOn && s.emailConverting);
  const editing = chatOn ? s.editing : mailEditing;
  const canEdit = chatOn ? s.converted && !s.converting && s.step2ConversionReady : mailReady && !s.emailConverting;
  const ads = adWordsOf(s);
  const blanks = blanksOf(s);
  const passed =
    made &&
    !busy &&
    blanks.chat.length === 0 &&
    blanks.mail.length === 0 &&
    ads.length === 0 &&
    (!chatOn || (s.step2ConversionReady && !s.tooLong)) &&
    (!mailOn || s.emailStepReady);
  const testCap = s.lockedToMe === true ? TEST_SEND_CAP_PARTNER : TEST_SEND_CAP_STAFF;
  // 서버가 남은 횟수를 알려 줬을 때만 적는다 — 모르는 수는 지어내지 않고 하루 상한만 보인다.
  const testLeftNote = s.testLeft ? ` (${s.testLeft.left}번 남음)` : "";
  const testUsedUp = s.testLeft !== null && s.testLeft.left <= 0;
  const chatFills = chatOn && s.fillFormVisible ? s.fillMarkers.filter((marker) => !(s.fillValues[marker] ?? "").trim()) : [];
  const chatText = person
    ? substituteVars(s.composedText, { representative: person.representative, company: person.companyName })
    : applyPreviewExamples(s.composedText);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {ads.length > 0 && (
        <Notice tone="orange" title="광고로 읽힐 수 있는 낱말이 있습니다">
          {ads.join(", ")}. 정보성 안내로 보내려면 이 표현을 빼 주십시오.
        </Notice>
      )}
      {chatOn && s.tooLong && <Notice tone="orange" title={composedLengthNotice(s.composedText.length)} />}
      <Panel title="고객이 받는 모습" note={made && person ? `${person.companyName || person.representative} 기준으로 보여 드립니다.` : undefined} flat>
        {!made && !streaming ? (
          busy ? (
            <Converting />
          ) : (
            <Sheet className="py-8">
              <Empty icon={FileText} title="아직 안내문이 없습니다" text="왼쪽에 원문을 쓰고 안내문으로 바꿔 주십시오." />
            </Sheet>
          )
        ) : (
          <>
            {s.selected.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 px-1">
                <span className="text-body-2-regular text-text-secondary">받는 사람으로 보기</span>
                <PickMenu
                  label="받는 사람으로 보기"
                  value={personKey}
                  options={s.selected.map((target) => ({ id: keyOf(target), label: target.companyName || target.representative || "-" }))}
                  onPick={memory.setWho}
                />
              </div>
            )}
            {chatOn &&
              (s.converting && !s.streamHasChunk ? (
                <Converting />
              ) : (
                s.composedText && <Bubble from="위들리">{marked(chatText)}</Bubble>
              ))}
            {mailOn && s.emailConverting && !mailReady && <Converting />}
            {mailOn && mailReady && (
              <Sheet className="flex flex-col gap-2">
                <Choice label="이메일 미리보기" value={s.previewDevice} options={DEVICES} onPick={s.setPreviewDevice} />
                <p className="break-all text-body-2-regular text-text-secondary">
                  WEDLY {s.myName || "담당자"} &lt;{EMAIL_FROM_ADDRESS}&gt;
                </p>
                <p className="break-keep text-body-semibold text-text-primary">
                  {EMAIL_SUBJECT_CHIP} {mail.subject}
                </p>
                <Hint>{mail.preheader}</Hint>
                <MailFrame html={s.previewHtml} device={s.previewDevice} loading={s.previewLoading} error={s.previewError} />
                {s.emailAttachments.length > 0 && (
                  <p className="break-all text-body-2-medium text-text-primary">
                    첨부파일 {s.emailAttachments.map((file) => file.fileName).join(", ")}
                  </p>
                )}
                <p className="border-t border-separator-border pt-2 text-body-2-regular text-text-secondary">메일 수신 설정 바꾸기</p>
              </Sheet>
            )}
            {made && (
              <Sheet className="flex flex-col gap-3">
                {chatFills.map((marker) => (
                  <FillRow
                    key={`chat-${marker}`}
                    marker={marker}
                    draft={memory.fills[`chat:${marker}`] ?? ""}
                    onDraft={(value) => memory.setFill(`chat:${marker}`, value)}
                    onApply={(value) => {
                      memory.setTouched(true);
                      s.setFillValues((prev) => ({ ...prev, [marker]: value }));
                    }}
                  />
                ))}
                {blanks.mail.map((marker) => (
                  <FillRow
                    key={`mail-${marker}`}
                    marker={marker}
                    draft={memory.fills[`mail:${marker}`] ?? ""}
                    onDraft={(value) => memory.setFill(`mail:${marker}`, value)}
                    onApply={(value) => {
                      memory.setTouched(true);
                      s.setEmailFilled((prev) => ({ ...prev, [marker]: value }));
                    }}
                  />
                ))}
                {chatOn && editing && (
                  <Textarea
                    label="안내문 고치기"
                    rows={8}
                    value={s.finalText}
                    onChange={(value) => {
                      memory.setTouched(true);
                      s.setFinalText(value);
                    }}
                  />
                )}
                {mailOn && editing && <MailBodyEditor s={s} memory={memory} />}
                <div className="flex flex-wrap gap-2">
                  {(editing || canEdit) && (
                    <Button
                      size="small"
                      variant="secondary"
                      leadingIcon={editing ? Check : Pencil}
                      className="max-sm:h-10"
                      onClick={() => (chatOn ? s.toggleEditing() : setMailEditing((on) => !on))}
                    >
                      {editing ? "고치기 끝" : "직접 고치기"}
                    </Button>
                  )}
                  {chatOn && (
                    <Button
                      size="small"
                      variant="secondary"
                      className="max-sm:h-10"
                      disabled={!s.canTestSend || testUsedUp}
                      onClick={() => {
                        s.setTestDone("");
                        s.setTestError("");
                        s.setTestOpen(true);
                      }}
                    >
                      내 번호로 시험 발송{testLeftNote || ` (하루 ${testCap}번)`}
                    </Button>
                  )}
                  {mailOn && mailReady && (
                    <Button
                      size="small"
                      variant="secondary"
                      className="max-sm:h-10"
                      disabled={s.emailTestSending || testUsedUp}
                      onClick={() => void s.testSendEmail()}
                    >
                      내 메일로 시험 발송{testLeftNote}
                    </Button>
                  )}
                </div>
                {testUsedUp && <Hint>시험 발송은 하루 {s.testLeft?.cap}번까지입니다.</Hint>}
                {chatOn && s.showTestSendWait && <Hint>{TEST_SEND_WAIT_HINT}</Hint>}
                {mailOn && mailReady && <Hint>{MAIL_TEST_NOTE}</Hint>}
                {mailOn && s.emailTestError && (
                  <Notice tone="red" title="시험 발송에 실패했습니다">
                    {testLimitMessage(s.emailTestError)}
                  </Notice>
                )}
                {mailOn && s.emailTestDone && <Notice title="시험 발송 완료">{s.emailTestDone}</Notice>}
                {passed && (
                  <p className="flex items-center gap-2 break-keep text-body-medium text-text-primary">
                    <Tile icon={Check} tone="green" />
                    발송 전 자동 점검을 통과했습니다. 광고성 표현과 빠진 정보가 없습니다.
                  </p>
                )}
              </Sheet>
            )}
          </>
        )}
      </Panel>
    </div>
  );
}

function Converting() {
  return (
    <Sheet>
      <div role="status" aria-busy="true" className="flex flex-col gap-2">
        <span className="text-body-medium text-text-primary">AI가 다듬는 중…</span>
        <Skeleton className="block h-4 w-full" />
        <Skeleton className="block h-4 w-5/6" />
        <Skeleton className="block h-4 w-2/3" />
      </div>
    </Sheet>
  );
}
