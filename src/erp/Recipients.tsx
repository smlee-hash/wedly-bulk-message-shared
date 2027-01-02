"use client";

// 1단계 — 보내는 곳, 받을 분 목록, 아래에 붙는 「지금 고른 사람」 줄.

import { useEffect, useRef, useState } from "react";
import { Button } from "@wedly/ui-shared/design/button";
import { Checkbox } from "@wedly/ui-shared/design/checkbox";
import { SearchField } from "@wedly/ui-shared/design/search-field";
import { Skeleton } from "@wedly/ui-shared/design/skeleton";
import { toast } from "@wedly/ui-shared/design/toast";
import { won } from "../screen/bulk-ui";
import { MAX_RECIPIENTS } from "../screen/limits";
import {
  CHANNEL_OPTIONS,
  MANAGER_ALL,
  MANAGER_LOCKED_LABEL,
  MANAGER_UNKNOWN_LABEL,
  droppedSummary,
  emailMode,
  managerControl,
} from "../screen/step1-helpers";
import { keyOf } from "../screen/useBulkState";
import { Choice, PickMenu } from "./controls";
import type { Bulk } from "./labels";
import { Notice, Panel, Sheet } from "./parts";
import { RecipientRow } from "./RecipientRow";

const CHANNELS = CHANNEL_OPTIONS.map((option) => ({ id: option.value, label: option.label }));

function ManagerFilter({ s }: { s: Bulk }) {
  const control = managerControl(s.lockedToMe);
  if (control === "picker") {
    const named = s.managerOptions.map((option) => ({ id: option.value, label: option.value === MANAGER_ALL ? "모든 담당" : option.label }));
    // 따로 붙는 글 없이 단추 하나. 거르지 않을 때만 항목 이름을 보이고, 걸린 거르기는 숨기지 않는다.
    return (
      <PickMenu
        label="담당 컨설턴트"
        value={s.managerFilter}
        face={s.managerFilter === MANAGER_ALL ? "담당 컨설턴트" : undefined}
        options={[...named.filter((option) => option.id === MANAGER_ALL), ...named.filter((option) => option.id !== MANAGER_ALL)]}
        onPick={s.onManagerChange}
      />
    );
  }
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="shrink-0 text-body-2-regular text-text-secondary">담당 컨설턴트</span>
      <span role="status" className="text-body-2-medium text-text-primary">
        {control === "locked" ? MANAGER_LOCKED_LABEL : MANAGER_UNKNOWN_LABEL}
      </span>
    </div>
  );
}

function LoadingRows() {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-2">
      <span className="sr-only">대상을 불러오는 중이에요</span>
      {[0, 1, 2, 3, 4, 5].map((index) => (
        <Skeleton key={index} className="block h-12 w-full" />
      ))}
    </div>
  );
}

export function Recipients({ s, onOpenCompany }: { s: Bulk; onOpenCompany?: (rowId: string) => void }) {
  const [onlyExcluded, setOnlyExcluded] = useState(false);
  const { manualEmails } = s;
  const seenEmails = useRef(manualEmails);

  useEffect(() => {
    if (manualEmails === seenEmails.current) return;
    const added = [...manualEmails.keys()].some((key) => !seenEmails.current.has(key));
    seenEmails.current = manualEmails;
    if (added) toast.success("이메일을 넣었습니다");
  }, [manualEmails]);

  const phase = s.listPhase;
  const ready = phase === "ready";
  const counts = s.targetCounts;
  const emailShown = emailMode(s.channel);
  const rows = onlyExcluded ? s.excluded : s.visibleTargets;
  const sendableShown = onlyExcluded ? 0 : s.sendableTargets.length;

  const next = () => {
    if (s.loadingTargets) {
      toast.info("대상을 불러오는 중이에요.");
      return;
    }
    if (!s.loadError && s.selectedCount === 0) {
      toast.error("받을 분을 먼저 골라 주세요.");
      return;
    }
    s.goStep(2);
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Choice label="보내는 곳" value={s.channel} options={CHANNELS} onPick={s.setChannel} />

      <Panel
        title={`받을 분 ${ready ? won(counts.contract) : "-"}곳`}
        note={`계약일이 적힌 고객이 자동으로 올라옵니다. 알림톡 가능 ${ready ? won(counts.chatOk) : "-"}곳 · 이메일 가능 ${ready ? won(counts.emailOk) : "-"}곳 · 자동 제외 ${ready ? won(counts.excluded) : "-"}곳`}
        flat
      >
        <Sheet className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <SearchField
              aria-label="받을 분 찾기"
              placeholder="상호명·대표자명·연락처·이메일"
              size="small"
              clearLabel="지우기"
              value={s.search}
              onChange={s.setSearch}
              className="w-72 max-sm:w-full"
              fieldClassName="max-sm:h-10"
            />
            <ManagerFilter s={s} />
            <Button size="small" variant="secondary" className="max-sm:h-10" onClick={() => setOnlyExcluded((on) => !on)}>
              {onlyExcluded ? "모두 보기" : `빠진 분 ${ready ? won(s.excluded.length) : "-"}곳 보기`}
            </Button>
          </div>

          {s.droppedPicked.length > 0 && (
            <Notice
              tone="orange"
              title={`${won(s.droppedPicked.length)}명은 고른 명단에서 자동으로 뺐습니다`}
              right={
                <Button size="small" variant="secondary" className="max-sm:h-10" onClick={() => s.setDroppedPicked([])}>
                  알림 닫기
                </Button>
              }
            >
              보낼 수 없게 바뀐 분이라 뺐습니다. {droppedSummary(s.droppedPicked)}
            </Notice>
          )}

          {phase === "loading" && <LoadingRows />}
          {phase === "error" && (
            <Notice
              tone="red"
              title="받을 분 목록을 불러오지 못했습니다"
              right={
                <Button size="small" variant="secondary" className="max-sm:h-10" onClick={s.retryLoad}>
                  다시 불러오기
                </Button>
              }
            >
              {s.loadError}
            </Notice>
          )}
          {ready && (
            <>
              <div className="border-b border-border-table pb-2">
                <Checkbox
                  className="min-h-8 max-sm:min-h-10"
                  isSelected={s.allChecked && !onlyExcluded}
                  isDisabled={sendableShown === 0}
                  onChange={() => s.toggleAll()}
                >
                  보낼 수 있는 {won(sendableShown)}곳 모두 고르기
                </Checkbox>
              </div>
              <ul className="thin-scroll -mt-3 max-h-[46vh] divide-y divide-separator-border overflow-y-auto">
                {rows.length === 0 ? (
                  <li className="py-3 text-body-regular text-text-secondary">
                    맞는 고객이 없습니다.
                    {s.lockedToMe === true && !s.search.trim() && !onlyExcluded && (
                      <span className="mt-1 block break-keep">본인 또는 같은 소속으로 배정된 계약 고객만 보입니다. 관리자에게 담당 컨설턴트·소속 설정을 확인해 주세요.</span>
                    )}
                  </li>
                ) : (
                  rows.map((target, index) => <RecipientRow key={`${keyOf(target)}-${index}`} s={s} target={target} onOpenCompany={onOpenCompany} />)
                )}
              </ul>
            </>
          )}
        </Sheet>
      </Panel>

      <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border-card bg-background-primary-default p-2 pl-4 shadow-dropdown">
        <p className="min-w-0 break-keep text-body-2-regular text-text-secondary">
          <span className="text-body-semibold tabular-nums text-text-primary">지금 고른 사람 {won(s.selectedCount)}명 </span>
          <span>한 번에 {won(MAX_RECIPIENTS)}명까지</span>
          {emailShown && <span> · 이메일 {won(s.pickedTotals.email)}명</span>}
          {s.hiddenPicked > 0 && <span> · 그중 {won(s.hiddenPicked)}명은 지금 화면에 안 보입니다</span>}
          {s.tooMany && <span className="block text-status-negative-text">한 번에 {won(MAX_RECIPIENTS)}명까지만 보낼 수 있습니다.</span>}
        </p>
        <Button variant="primary" className="max-sm:h-10 max-sm:w-full" onClick={next}>
          안내문 만들러 가기
        </Button>
      </div>
    </div>
  );
}
