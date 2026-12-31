"use client";

// 서버가 그린 메일 HTML 을 그대로 띄운다(화면이 서식을 따로 그리면 실제 나가는 메일과 달라진다).
// sandbox 에 allow-scripts 를 주지 않는다. allow-same-origin 은 높이를 재려고만 켠다.

import { useCallback, useEffect, useRef, useState } from "react";
import { cx } from "@wedly/ui-shared/design/cx";
import { Skeleton } from "@wedly/ui-shared/design/skeleton";
import { Notice } from "./parts";

const WIDTH = { desktop: 600, mobile: 300 } as const;
const MIN_HEIGHT = 240;
const MAX_HEIGHT = 2400;

export function MailFrame({ html, device, loading, error }: { html: string; device: "desktop" | "mobile"; loading: boolean; error: string }) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(MIN_HEIGHT);

  const measure = useCallback(() => {
    const doc = frameRef.current?.contentDocument;
    if (!doc) return;
    const found = Math.max(doc.documentElement?.scrollHeight ?? 0, doc.body?.scrollHeight ?? 0);
    if (found > 0) setHeight(Math.min(Math.max(found + 8, MIN_HEIGHT), MAX_HEIGHT));
  }, []);

  // 글꼴·그림이 늦게 오면 높이가 자란다 — 그린 뒤 한 번 더 잰다.
  useEffect(() => {
    if (!html) return undefined;
    const timer = setTimeout(measure, 400);
    return () => clearTimeout(timer);
  }, [html, measure]);

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {html ? (
        <iframe
          ref={frameRef}
          title="위들리 서식 미리보기"
          srcDoc={html}
          sandbox="allow-same-origin"
          onLoad={measure}
          style={{ height, maxWidth: WIDTH[device] }}
          className={cx("w-full self-center rounded-lg border border-border-card bg-background-inner-default")}
        />
      ) : loading ? (
        <div role="status" aria-busy="true" className="flex flex-col gap-2 rounded-lg border border-border-card p-3">
          <span className="sr-only">미리보기를 불러오는 중입니다</span>
          <Skeleton className="block h-4 w-2/3" />
          <Skeleton className="block h-4 w-full" />
          <Skeleton className="block h-4 w-5/6" />
        </div>
      ) : (
        <p className="break-keep rounded-lg border border-border-card p-3 text-body-regular text-text-secondary">안내문을 만들면 여기에 메일 모양이 나옵니다.</p>
      )}
      {error && (
        <Notice tone="red" title="미리보기를 불러오지 못했습니다">
          {error}
        </Notice>
      )}
    </div>
  );
}
