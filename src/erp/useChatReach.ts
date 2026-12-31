"use client";

import { useCallback, useEffect, useState } from "react";
import { keyOf, type Target } from "../screen/useBulkState";

/**
 * 번호 기준으로 알림톡이 갈 수 있는 사람인지 적어 둔다.
 * 「둘 다」에서 고른 줄의 `sendable` 은 번호·이메일 가운데 하나만 되면 참이라, 그 값만 세면 알림톡 비용이 부풀려진다.
 * 검색으로 목록에서 빠진 사람도 기억해야 하므로 화면 뿌리에서 부른다.
 */
export function useChatReach(rows: readonly Target[]): (target: Target) => boolean {
  const [seen, setSeen] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  useEffect(() => {
    setSeen((previous) => {
      const next = new Map(previous);
      for (const row of rows) next.set(keyOf(row), row.sendable);
      return next;
    });
  }, [rows]);
  return useCallback((target: Target) => seen.get(keyOf(target)) ?? target.sendable, [seen]);
}
