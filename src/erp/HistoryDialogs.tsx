"use client";

// 「서식 보기」(실제로 나간 본문)와 「기록」(신호를 시간순으로) 창.
// 네 갈래(불러오는 중·내용·없음·실패)를 모두 그린다. 글은 서버와 history-helpers 가 정본이다.

import { BellOff, CheckCheck, Clock, Eye, MailX, MessageCircle, Paperclip, PencilLine, Send, ShieldAlert, XCircle } from "lucide-react";
import { Button } from "@wedly/ui-shared/design/button";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@wedly/ui-shared/design/modal";
import {
  MAIL_EMPTY_HINT,
  MAIL_EMPTY_TITLE,
  MAIL_EXPIRED_HINT,
  MAIL_EXPIRED_TITLE,
  TIMELINE_EMPTY_TITLE,
  TIMELINE_ERROR_TITLE,
  companyMetaLine,
  formatTimelineTime,
  mailModalTitle,
  timelineAddressLine,
  timelineModalTitle,
  timelineTone,
  type HistoryMailState,
  type HistoryTimelineState,
  type TimelineTone,
} from "../screen/history-helpers";
import { dash, signalText, when } from "./labels";
import { MailFrame } from "./MailFrame";
import { Hint, Line, Notice, PHONE_CLOSE, Sheet, Tile, type ScreenIcon, type Tone } from "./parts";
import { Waiting } from "./table";

/** 새 화면의 탭 이름은 「보내기」다. */
const EXPIRED_HINT = MAIL_EXPIRED_HINT.replace("「발송하기」", "「보내기」");

const TONE: Record<TimelineTone, Tone> = { blue: "blue", green: "green", red: "red", purple: "orange", muted: "gray" };

const ICON: Record<string, ScreenIcon> = {
  sent: Send,
  delivered: CheckCheck,
  viewed: Eye,
  attachment: Paperclip,
  chat_viewed: MessageCircle,
  bounced: MailX,
  failed: XCircle,
  complained: ShieldAlert,
  unsubscribed: BellOff,
  manual_email_entered: PencilLine,
};

function Retry({ onClick }: { onClick: () => void }) {
  return (
    <Button size="small" variant="secondary" className="max-sm:h-10" onClick={onClick}>
      다시 시도
    </Button>
  );
}

export function MailDialog({ mail, onClose, onRetry }: { mail: HistoryMailState | null; onClose: () => void; onRetry: () => void }) {
  const title = mailModalTitle(mail?.subject);
  return (
    <Modal
      isOpen={Boolean(mail)}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      size="xl"
      aria-label={title}
    >
      <ModalHeader title={title} description={mail ? companyMetaLine(mail) : undefined} closeLabel="닫기" className={PHONE_CLOSE} />
      <ModalBody>
        {!mail ? null : mail.error ? (
          <Notice tone="red" title="서식을 불러오지 못했어요" right={<Retry onClick={onRetry} />}>
            {mail.error}
          </Notice>
        ) : mail.expired ? (
          <Notice title={MAIL_EXPIRED_TITLE}>{EXPIRED_HINT}</Notice>
        ) : mail.loading ? (
          <Waiting />
        ) : mail.html ? (
          <MailFrame html={mail.html} device="desktop" loading={false} error="" />
        ) : (
          <Notice title={MAIL_EMPTY_TITLE}>{MAIL_EMPTY_HINT}</Notice>
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" className="max-sm:h-10" onClick={onClose}>
          닫기
        </Button>
      </ModalFooter>
    </Modal>
  );
}

// 공용 안내 글(history-helpers)은 옛 화면의 말(「확인함」)이라, 새 화면은 「열어 봄」으로 따로 적는다.
const EMPTY_HINT = "도착·열어 봄 신호는 보낸 뒤 몇 초~몇 분 지나 들어옵니다. 잠시 뒤 다시 열어 보세요.";
const OPENED_NOTE =
  "「열어 봄」은 받은 분이 메일 안의 첨부·단추·「브라우저에서 보기」를 눌렀을 때만 찍힙니다. 메일을 읽기만 하면 「도착」까지만 보입니다.";

function TimelineList({ timeline }: { timeline: HistoryTimelineState }) {
  return (
    <>
      <ol aria-label="받은 분의 기록" className="flex flex-col gap-3">
        {timeline.items.map((item, index) => (
          <li key={`${item.at}-${item.kind}-${index}`} className="flex items-start gap-3">
            <Tile icon={ICON[String(item.kind).trim()] ?? Clock} tone={TONE[timelineTone(item.kind)]} />
            <div className="min-w-0 flex-1">
              <p className="break-keep text-body-semibold text-text-primary">{signalText(item.title) || "-"}</p>
              {item.detail && <p className="mt-0.5 break-keep text-body-2-regular text-text-secondary">{item.detail}</p>}
              <time className="mt-0.5 block text-body-2-regular tabular-nums text-text-secondary">{dash(formatTimelineTime(item.at))}</time>
            </div>
          </li>
        ))}
      </ol>
      <Hint>{OPENED_NOTE}</Hint>
    </>
  );
}

export function TimelineDialog({ timeline, onClose, onRetry }: { timeline: HistoryTimelineState | null; onClose: () => void; onRetry: () => void }) {
  const title = timelineModalTitle(timeline?.companyName);
  return (
    <Modal
      isOpen={Boolean(timeline)}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      size="lg"
      aria-label={title}
    >
      <ModalHeader title={title} closeLabel="닫기" className={PHONE_CLOSE} />
      <ModalBody>
        {timeline && (
          <div className="flex flex-col gap-3">
            <Sheet className="border border-border-card py-1">
              <dl className="divide-y divide-separator-border">
                <Line name="받는 주소">{dash(timelineAddressLine(timeline))}</Line>
                <Line name="안내">{timeline.subject || "-"}</Line>
                <Line name="보낸 사람">{[timeline.senderName, when(timeline.jobCreatedAt)].filter((part) => part && part !== "-").join(" · ") || "-"}</Line>
              </dl>
            </Sheet>
            {timeline.error ? (
              <Notice tone="red" title={TIMELINE_ERROR_TITLE} right={<Retry onClick={onRetry} />}>
                {timeline.error}
              </Notice>
            ) : timeline.loading ? (
              <Waiting />
            ) : timeline.items.length === 0 ? (
              <Notice title={TIMELINE_EMPTY_TITLE}>{EMPTY_HINT}</Notice>
            ) : (
              <TimelineList timeline={timeline} />
            )}
          </div>
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" className="max-sm:h-10" onClick={onClose}>
          닫기
        </Button>
      </ModalFooter>
    </Modal>
  );
}
