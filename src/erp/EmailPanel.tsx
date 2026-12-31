"use client";

// 2단계 이메일 쪽 — 제목·미리보기 문구·첨부, 서버가 알려 준 안전 안내, 본문 고치기.
// 값·요청은 모두 useBulkState 가 갖고 있고 여기는 그리기만 한다.

import { useRef } from "react";
import { Paperclip } from "lucide-react";
import { Button } from "@wedly/ui-shared/design/button";
import { Input } from "@wedly/ui-shared/design/input";
import { Textarea } from "@wedly/ui-shared/design/textarea";
import { toast } from "@wedly/ui-shared/design/toast";
import { ATTACH_DROP_NOTE, factLockNotice, fileSizeLabel, subjectHints } from "../screen/step2-helpers";
import type { Bulk, ComposeMemory } from "./labels";
import { Hint, Notice, Panel, Sheet } from "./parts";

export function EmailPanel({ s, memory }: { s: Bulk; memory: ComposeMemory }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const ready = Boolean(s.emailBody);
  const hints = ready ? subjectHints(s.emailSubject, s.emailPreheader) : [];
  const edit = (apply: () => void) => {
    memory.setTouched(true);
    apply();
  };

  return (
    <Panel title="이메일 제목" flat>
      <Sheet className="flex flex-col gap-3">
        <Input label="제목" value={s.emailSubject} isDisabled={!ready} onChange={(value) => edit(() => s.setEmailSubject(value))} />
        <Input label="미리보기 문구" value={s.emailPreheader} isDisabled={!ready} onChange={(value) => edit(() => s.setEmailPreheader(value))} />
        {!ready && <Hint>안내문으로 바꾸면 제목과 문구가 채워집니다.</Hint>}
        {hints.map((hint) => (
          <Hint key={hint}>{hint}</Hint>
        ))}
        <input
          ref={fileRef}
          type="file"
          multiple
          className="hidden"
          aria-label="첨부할 파일 고르기"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (files.length) void s.addAttachments(files);
          }}
        />
        <Button
          size="small"
          variant="secondary"
          leadingIcon={Paperclip}
          className="self-start max-sm:h-10"
          disabled={s.attachUploading}
          onClick={() => fileRef.current?.click()}
        >
          첨부파일 넣기
        </Button>
        <Hint>{ATTACH_DROP_NOTE}</Hint>
        {s.attachUploading && (
          <p role="status" className="break-keep text-body-2-regular text-text-secondary">
            파일을 올리는 중입니다…
          </p>
        )}
        {s.emailAttachments.map((file) => (
          <div key={file.uploadId} className="flex flex-wrap items-center justify-between gap-2 border-t border-separator-border pt-2">
            <span className="min-w-0 flex-1 break-all text-body-2-medium text-text-primary">
              첨부파일 {file.fileName} · {fileSizeLabel(file.bytes)}
            </span>
            <Button
              size="xs"
              variant="secondary"
              className="max-sm:h-10"
              onClick={() => {
                s.removeAttachment(file.uploadId);
                toast.success("첨부파일을 뺐습니다");
              }}
            >
              첨부파일 빼기
            </Button>
          </div>
        ))}
        {s.attachError && (
          <p role="alert" className="break-keep text-body-2-medium text-status-negative-text">
            {s.attachError}
          </p>
        )}
      </Sheet>
    </Panel>
  );
}

/** 서버가 알려 준 이메일 안전 안내 — 실패·광고 문장·원문과 다름·손본 곳. */
export function MailNotices({ s }: { s: Bulk }) {
  const fact = factLockNotice(s.factLock);
  return (
    <>
      {s.emailError && (
        <Notice tone="red" title="이메일 안내문을 만들지 못했습니다">
          {s.emailError}
        </Notice>
      )}
      {s.adSentences.length > 0 && (
        <Notice tone="red" title="광고로 읽히는 문장이 있어 보낼 수 없습니다">
          이 문장을 지우거나 고쳐 주십시오. {s.adSentences.map((line) => `「${line.trim()}」`).join(" ")}
        </Notice>
      )}
      {fact && (
        <Notice tone={fact.tone === "error" ? "red" : "blue"} title={fact.title}>
          {fact.detail}
        </Notice>
      )}
      {s.emailWarnings.length > 0 && <Notice title="정리하면서 손본 곳이 있습니다">{s.emailWarnings.join(" · ")}</Notice>}
    </>
  );
}

/** 「직접 고치기」 중일 때 이메일 본문을 칸별로 고친다. 미리보기 틀 안 글자는 직접 고치지 않는다. */
export function MailBodyEditor({ s, memory }: { s: Bulk; memory: ComposeMemory }) {
  const body = s.emailBody;
  if (!body) return null;
  const change = (path: string) => (value: string) => {
    memory.setTouched(true);
    s.editEmailBody(path, value);
  };
  return (
    <div role="group" aria-label="이메일 본문 고치기" className="flex flex-col gap-3">
      <Textarea label="한 줄 결론" rows={2} value={body.conclusion} onChange={change("conclusion")} />
      <Input label="결론 아래 한 줄" value={body.conclusion_sub} onChange={change("conclusion_sub")} />
      {body.facts.map((fact, index) => (
        <div key={`fact-${index}`} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Input label={`핵심 사실 ${index + 1} 이름`} value={fact.label} onChange={change(`facts[${index}].label`)} />
          <Input label={`핵심 사실 ${index + 1} 값`} value={fact.value} onChange={change(`facts[${index}].value`)} />
        </div>
      ))}
      {body.sections.map((section, index) => (
        <div key={`section-${index}`} className="flex flex-col gap-2">
          <Input label={`소제목 ${index + 1}`} value={section.title} onChange={change(`sections[${index}].title`)} />
          {section.bullets.map((line, at) => (
            <Textarea
              key={`section-${index}-${at}`}
              label={`소제목 ${index + 1}의 줄 ${at + 1}`}
              rows={2}
              value={line}
              onChange={change(`sections[${index}].bullets[${at}]`)}
            />
          ))}
        </div>
      ))}
      <Textarea label="해 주실 일" rows={2} value={body.action.what} onChange={change("action.what")} />
      <Input label="언제까지" value={body.action.when} onChange={change("action.when")} />
      <Input label="어떻게" value={body.action.how} onChange={change("action.how")} />
      <Input label="버튼 글자" value={body.action.button_label} onChange={change("action.button_label")} />
      <Textarea label="맺음말" rows={2} value={body.closing} onChange={change("closing")} />
    </div>
  );
}
