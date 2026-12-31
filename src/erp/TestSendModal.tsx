"use client";

// 「내 번호로 시험 발송」 창 — 지금 화면과 같은 글·같은 막는 조건.

import { MessageCircle } from "lucide-react";
import { Button } from "@wedly/ui-shared/design/button";
import { Input } from "@wedly/ui-shared/design/input";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@wedly/ui-shared/design/modal";
import { testLimitMessage, type Bulk } from "./labels";
import { Hint, Notice, PHONE_CLOSE } from "./parts";

const won = (value: number) => value.toLocaleString("ko-KR");

export function TestSendModal({ s }: { s: Bulk }) {
  const close = () => {
    if (!s.testSending) s.setTestOpen(false);
  };
  return (
    <Modal
      isOpen={s.testOpen}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      isDismissable={!s.testSending}
      isKeyboardDismissDisabled={s.testSending}
      size="sm"
      aria-label="내 번호로 시험 발송"
    >
      <ModalHeader
        title="내 번호로 시험 발송"
        description="고객이 받는 그대로 — 카카오 알림톡 한 통을 보냅니다."
        closeLabel="닫기"
        className={PHONE_CLOSE}
      />
      <ModalBody>
        <div className="flex flex-col gap-3">
          <Input label="받을 휴대폰 번호" type="tel" placeholder="010-0000-0000" value={s.testPhone} onChange={s.setTestPhone} />
          <Notice title={`알림톡 1통(${won(s.pricing.alimtalkWon)}원)이 갑니다`}>
            카카오톡으로 안내 알림이 오고, 버튼을 누르면 안내문이 담긴 채팅방이 열립니다 — 고객이 겪는 순서 그대로입니다.
            <span className="mt-1 block">
              안내 내용은 「{s.testNoticeCategoryLabel}」로 나갑니다
              {!s.noticeCategoryPicked && " — 3단계에서 고르면 그 값으로 나가요"}.
            </span>
            <span className="mt-1 block">예전에 시험해 본 번호는 채널톡에 번호가 남아 있어 문자도 함께 올 수 있어요.</span>
          </Notice>
          <Hint>
            개인화 값은 {"{대표명}"}=홍길동, {"{회사명}"}=시험회사로 채워 보냅니다. 「확인 필요」 표시가 남아 있어도 시험 발송은 됩니다.
          </Hint>
          {s.testError && (
            <Notice tone="red" title="시험 발송에 실패했습니다">
              {testLimitMessage(s.testError)}
            </Notice>
          )}
          {s.testDone && <Notice title="시험 발송 완료">{s.testDone}</Notice>}
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" className="max-sm:h-10" disabled={s.testSending} onClick={close}>
          닫기
        </Button>
        <Button
          variant="primary"
          leadingIcon={MessageCircle}
          className="max-sm:h-10"
          disabled={!s.testPhone.trim() || !s.canTestSend || s.testSending}
          onClick={() => void s.testSend()}
        >
          알림톡으로 시험 발송
        </Button>
      </ModalFooter>
    </Modal>
  );
}
