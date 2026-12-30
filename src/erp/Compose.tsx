"use client";

// 2단계 — 왼쪽에 원문(과 이메일 제목), 오른쪽에 고객이 받는 모습.
// 손으로 고친 글이 있으면 다시 만들기 전에 먼저 묻는다.

import { useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import { Button } from "@wedly/ui-shared/design/button";
import { Textarea } from "@wedly/ui-shared/design/textarea";
import { toast } from "@wedly/ui-shared/design/toast";
import { MIN_ORIGINAL_LEN } from "../screen/step2-helpers";
import { ComposePreview } from "./ComposePreview";
import { Confirm } from "./controls";
import { EmailPanel, MailNotices } from "./EmailPanel";
import {
  ORIGINAL_MAX_LEN,
  SAMPLE_ORIGINAL,
  adWordsOf,
  blanksOf,
  chatUsed,
  mailUsed,
  type Bulk,
  type ComposeMemory,
} from "./labels";
import { Foot, Hint, Panel, Sheet } from "./parts";
import { TestSendModal } from "./TestSendModal";

const TOKENS = [
  { label: "대표명", token: "{대표명}" },
  { label: "회사명", token: "{회사명}" },
] as const;

interface Ask {
  title: string;
  text: string;
  yes: string;
  run: () => void;
}

export function Compose({ s, memory }: { s: Bulk; memory: ComposeMemory }) {
  const chatOn = chatUsed(s);
  const mailOn = mailUsed(s);
  const [ask, setAsk] = useState<Ask | null>(null);
  const made = (chatOn && s.converted) || (mailOn && Boolean(s.emailBody));
  const busy = (chatOn && s.converting) || (mailOn && s.emailConverting);

  /** 손댄 안내문이 있으면 먼저 묻고, 없으면 바로 한다. */
  const guard = (yes: string, run: () => void) => {
    if (!memory.touched) {
      run();
      return;
    }
    setAsk({
      title: "고친 글이 사라집니다",
      text: "원문으로 안내문을 다시 만들면 직접 고친 내용과 채운 값이 사라집니다. 계속할까요?",
      yes,
      run,
    });
  };

  const convertNow = () => {
    memory.clearFills();
    if (chatOn) void s.convert({ force: true });
    if (mailOn) void s.convertEmail({ force: true });
  };

  const convert = () => {
    const raw = s.originalText.trim();
    if (!raw) {
      toast.error("원문을 먼저 써 주세요.");
      return;
    }
    if (raw.length < MIN_ORIGINAL_LEN) {
      toast.error("조금 더 자세히 적어 주세요.");
      return;
    }
    guard("다시 바꾸기", convertNow);
  };

  const sample = () => {
    const current = s.originalText.trim();
    if (current && current !== SAMPLE_ORIGINAL) {
      setAsk({ title: "원문을 바꿀까요?", text: "지금 쓴 원문이 예시 글로 바뀝니다.", yes: "예시 넣기", run: () => s.setOriginalText(SAMPLE_ORIGINAL) });
      return;
    }
    guard("예시 넣기", () => s.setOriginalText(SAMPLE_ORIGINAL));
  };

  const next = () => {
    const blanks = blanksOf(s);
    if ((chatOn && !s.step2ConversionReady) || (mailOn && !s.emailBody)) {
      toast.error("원문을 안내문으로 먼저 바꿔 주세요.");
      return;
    }
    if (blanks.chat.length || blanks.mail.length) {
      toast.error("[확인 필요] 빈칸을 먼저 채워 주세요.");
      return;
    }
    if (mailOn && adWordsOf(s).length) {
      toast.error("광고로 읽히는 낱말이 있어 이메일을 보낼 수 없습니다.");
      return;
    }
    s.goStep(3);
  };

  return (
    <>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <Panel title="보내고 싶은 내용" flat>
            <Sheet className="flex flex-col gap-3">
              <Textarea
                ref={s.originalRef}
                label="원문"
                placeholder="예) 필요한 서류를 이번 주 안에 보내 주세요."
                rows={5}
                maxLength={ORIGINAL_MAX_LEN}
                showCount
                value={s.originalText}
                onChange={(value) => guard("원문 고치기", () => s.setOriginalText(value))}
              />
              <div className="flex flex-wrap items-center gap-1.5">
                <Hint>눌러서 넣기</Hint>
                {TOKENS.map((chip) => (
                  <Button
                    key={chip.token}
                    size="xs"
                    variant="secondary"
                    leadingIcon={Plus}
                    className="max-sm:h-10"
                    onClick={() => guard("원문 고치기", () => s.insertToken(chip.token))}
                  >
                    {chip.label}
                  </Button>
                ))}
                <Button size="xs" variant="secondary" className="max-sm:h-10" onClick={sample}>
                  예시 넣기
                </Button>
              </div>
              <Button variant="secondary" leadingIcon={Sparkles} className="max-sm:h-10" disabled={busy} onClick={convert}>
                {made ? "다시 바꾸기" : "안내문으로 바꾸기"}
              </Button>
            </Sheet>
          </Panel>
          {mailOn && (
            <>
              <EmailPanel s={s} memory={memory} />
              <MailNotices s={s} />
            </>
          )}
        </div>
        <ComposePreview s={s} memory={memory} />
      </div>
      <Foot>
        <Button variant="secondary" className="max-sm:h-10" onClick={() => s.goStep(1)}>
          이전 단계
        </Button>
        <Button variant="primary" className="max-sm:h-10" onClick={next}>
          발송 확인으로
        </Button>
      </Foot>
      <Confirm
        open={ask !== null}
        title={ask?.title ?? ""}
        yes={ask?.yes ?? ""}
        onClose={() => setAsk(null)}
        onYes={() => {
          memory.setTouched(false);
          ask?.run();
          setAsk(null);
        }}
      >
        {ask?.text}
      </Confirm>
      <TestSendModal s={s} />
    </>
  );
}
