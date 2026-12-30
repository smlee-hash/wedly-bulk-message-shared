"use client";

// 문자 및 이메일 — ERP 새 화면. 자료·발송 판단은 지금 화면과 같은 useBulkState 하나가 한다.
// 화면을 열거나 탭·단계를 옮기는 것만으로는 아무것도 보내지 않는다.

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "@wedly/ui-shared/design/cx";
import { useBulkState, type Step } from "../screen/useBulkState";
import { Compose } from "./Compose";
import { PillTabs, Steps } from "./controls";
import { History } from "./History";
import { TimelineDialog } from "./HistoryDialogs";
import { STEP_NAMES, TABS, type ComposeMemory, type TabId } from "./labels";
import { Manual } from "./Manual";
import { Notice } from "./parts";
import { Recipients } from "./Recipients";
import { SendStatus } from "./SendStatus";
import { Step3 } from "./Step3";
import { useChatReach } from "./useChatReach";

/** 화면 머리에 끼우는 값 — ERP 는 `ScreenHead` 에 그대로 넘기면 된다. */
export interface ErpScreenHead {
  tabs: readonly { id: TabId; label: string }[];
  tab: TabId;
  onTab: (id: TabId) => void;
}

export interface ErpBulkMessageScreenProps {
  /** 탭을 화면 머리에 끼우는 방법. 안 주면 화면 안에 탭을 그린다. */
  renderHead?: (head: ErpScreenHead) => ReactNode;
  /** 업체명을 눌렀을 때 업체 상세를 여는 방법. 안 주면 업체명은 글자로만 보인다. */
  onOpenCompany?: (rowId: string) => void;
  /** 떠나면 사라지는 것(고른 받는 사람·적던 글·첨부)이 생기거나 없어질 때 알려 준다. */
  onDirtyChange?: (dirty: boolean) => void;
}

function nextTab(key: string, now: TabId): TabId {
  const at = TABS.findIndex((item) => item.id === now);
  const last = TABS.length - 1;
  if (key === "Home") return TABS[0].id;
  if (key === "End") return TABS[last].id;
  if (key === "ArrowLeft") return TABS[at <= 0 ? last : at - 1].id;
  return TABS[at >= last ? 0 : at + 1].id;
}

export function ErpBulkMessageScreen({ renderHead, onOpenCompany, onDirtyChange }: ErpBulkMessageScreenProps) {
  const s = useBulkState();
  const chatReach = useChatReach(s.mergedTargets);
  const [tab, setTab] = useState<TabId>("send");
  const companyKey = useRef("");

  // 2단계에서 적던 것은 단계·탭을 옮겨도 남게 여기서 든다.
  const [touched, setTouched] = useState(false);
  const [fills, setFills] = useState<Record<string, string>>({});
  const [who, setWho] = useState("");
  const memory: ComposeMemory = {
    touched,
    setTouched,
    fills,
    setFill: (key, value) => setFills((now) => ({ ...now, [key]: value })),
    clearFills: () => setFills({}),
    who,
    setWho,
  };
  const restart = () => {
    s.restartSend();
    setTouched(false);
    setFills({});
    setWho("");
  };

  // 발송을 시작한 뒤(jobId)에는 서버가 이어 가므로 떠나도 잃는 것이 없다.
  const dirty =
    !s.jobId &&
    (s.selectedCount > 0 ||
      s.emailAttachments.length > 0 ||
      Boolean(s.emailBody) ||
      [s.originalText, s.finalText, s.emailSubject, s.emailPreheader].some((text) => text.trim() !== ""));
  // 부모가 새 함수를 넘겨도 다시 부르지 않고, 값이 바뀔 때와 화면이 사라질 때만 부른다.
  const tell = useRef(onDirtyChange);
  tell.current = onDirtyChange;
  const told = useRef(false);
  useEffect(() => {
    if (told.current === dirty) return;
    told.current = dirty;
    tell.current?.(dirty);
  }, [dirty]);
  useEffect(
    () => () => {
      if (!told.current) return;
      told.current = false;
      tell.current?.(false);
    },
    [],
  );

  // 주소에 #history 나 #bulk-manual-… 이 붙어 오면 그 탭을 연다.
  useEffect(() => {
    const hash = window.location.hash;
    if (hash === "#history") setTab("history");
    else if (hash.startsWith("#bulk-manual-")) setTab("manual");
  }, []);

  // 기록 조회는 「보낸 기록」 탭을 열었을 때만 나간다.
  const { setHistoryActive, closeHistoryTimeline } = s;
  useEffect(() => {
    setHistoryActive(tab === "history");
  }, [tab, setHistoryActive]);

  // 탭이 실제로 바뀌면 열려 있던 「기록」 창을 닫는다.
  const before = useRef(tab);
  useEffect(() => {
    if (before.current === tab) return;
    before.current = tab;
    closeHistoryTimeline();
  }, [tab, closeHistoryTimeline]);

  /** 탭 줄은 ←/→ 와 Home/End 로도 옮긴다. 머리에 끼운 탭(다른 자리에 그려진 것)의 글쇠도 여기로 온다. */
  const onTabKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const target = event.target as HTMLElement;
    if (!TABS.some((item) => item.label === target.textContent)) return;
    event.preventDefault();
    const next = nextTab(event.key, tab);
    setTab(next);
    const label = TABS.find((item) => item.id === next)?.label;
    const buttons = target.closest('[role="tablist"], nav')?.querySelectorAll("button") ?? [];
    Array.from(buttons).find((button) => button.textContent === label)?.focus();
  };

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <div className="contents" onKeyDown={onTabKeys}>
        {renderHead ? renderHead({ tabs: TABS, tab, onTab: setTab }) : <PillTabs label="문자 및 이메일" items={TABS} value={tab} onPick={setTab} />}
      </div>

      {s.errorMsg && (
        <Notice tone="red" title="문제가 생겼어요">
          {s.errorMsg}
        </Notice>
      )}

      {/* 보내기 판은 떼지 않고 숨긴다 — 다른 탭을 보고 와도 고른 사람과 쓰던 글이 남는다. */}
      <div role="tabpanel" id="bm-erp-panel-send" aria-label="보내기" hidden={tab !== "send"}>
        <div className={cx("mx-auto flex w-full flex-col gap-4", s.step === 2 ? "max-w-5xl" : "max-w-4xl")}>
          <Steps names={STEP_NAMES} current={s.step} locked={Boolean(s.jobId)} onGo={(step) => s.goStep(step as Step)} />
          {s.step === 1 && <Recipients s={s} onOpenCompany={onOpenCompany} />}
          {s.step === 2 && <Compose s={s} memory={memory} />}
          {s.step === 3 &&
            (s.jobId ? (
              <SendStatus s={s} onRestart={restart} />
            ) : (
              // 되살린 화면에서는 확인 표를 안 그린다 — 대상·안내문이 복원되지 않아 0명·0원으로 보인다.
              !s.restoredFromStore && <Step3 s={s} memory={memory} chatReach={chatReach} />
            ))}
        </div>
      </div>

      <div role="tabpanel" id="bm-erp-panel-history" aria-label="보낸 기록" hidden={tab !== "history"}>
        {tab === "history" && <History s={s} companyKey={companyKey} onOpenCompany={onOpenCompany} />}
      </div>

      <div role="tabpanel" id="bm-erp-panel-manual" aria-label="사용 방법" hidden={tab !== "manual"}>
        {tab === "manual" && <Manual lockedToMe={s.lockedToMe} />}
      </div>

      {/* 「기록」 창은 어느 탭에서 열어도 뜨도록 탭 밖에 한 번만 둔다. */}
      <TimelineDialog timeline={s.historyTimeline} onClose={s.closeHistoryTimeline} onRetry={s.retryHistoryTimeline} />
    </div>
  );
}
