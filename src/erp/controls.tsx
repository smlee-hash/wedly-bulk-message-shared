"use client";

// 고르기·단계·탭·확인 창 — ERP 새 화면 키트와 같은 모양.

import { useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@wedly/ui-shared/design/button";
import { cx } from "@wedly/ui-shared/design/cx";
import { Dropdown, DropdownGroup, DropdownItem, DropdownPopover, DropdownTrigger } from "@wedly/ui-shared/design/dropdown";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@wedly/ui-shared/design/modal";
import { PHONE_CLOSE, RING } from "./parts";

export function Choice<T extends string>({ label, value, options, onPick }: {
  label: string;
  value: T;
  options: readonly { id: T; label: string }[];
  onPick: (id: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const on = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onPick(option.id)}
            className={cx(
              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-body-medium max-sm:h-10",
              RING,
              on ? "border-accent-500 bg-accent-50 text-accent-600" : "border-border-card bg-background-inner-default text-text-primary hover:bg-background-primary-hover",
            )}
          >
            {on && <Check className="size-4" aria-hidden />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** 단계 표시. 지난 단계 이름을 누르면 그 단계로 돌아간다. locked 면(이미 보낸 뒤) 돌아가지 않는다. */
export function Steps({ names, current, onGo, locked = false }: { names: readonly string[]; current: number; onGo: (step: number) => void; locked?: boolean }) {
  return (
    <ol aria-label="하는 순서" className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {names.map((name, index) => {
        const step = index + 1;
        const on = step === current;
        const done = step < current;
        const body = (
          <>
            <span
              aria-hidden
              className={cx(
                "flex size-6 shrink-0 items-center justify-center rounded-full text-body-2-semibold tabular-nums",
                on ? "bg-accent-500 text-text-white" : done ? "bg-pill-tab-blue-selected-background text-accent-600 dark:text-accent-300" : "bg-background-tertiary-default text-text-secondary",
              )}
            >
              {done ? <Check className="size-4" aria-hidden /> : step}
            </span>
            <span className={cx("whitespace-nowrap", on ? "text-body-semibold text-text-primary" : "text-body-regular text-text-secondary max-sm:sr-only")}>{name}</span>
          </>
        );
        return (
          <li key={name} aria-current={on ? "step" : undefined} className="relative flex shrink-0 items-center gap-1">
            {index > 0 && <span aria-hidden className="mx-1 h-px w-5 bg-border-card max-sm:mx-0 max-sm:w-3" />}
            {done && !locked ? (
              <button
                type="button"
                onClick={() => onGo(step)}
                className={cx("flex min-h-9 items-center gap-2 rounded-lg px-1.5 hover:bg-background-secondary-default max-sm:min-h-10 max-sm:min-w-10 max-sm:justify-center max-sm:px-0", RING)}
              >
                {body}
              </button>
            ) : (
              <span className="flex min-h-9 items-center gap-2 px-1.5 max-sm:px-0.5">{body}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function PickMenu<T extends string>({ label, value, options, onPick, className, empty, face }: {
  label: string;
  value: T;
  options: readonly { id: T; label: string }[];
  onPick: (id: T) => void;
  className?: string;
  /** 아직 고른 값이 없을 때 보이는 글. */
  empty?: string;
  /** 단추에 보이는 글만 바꾼다. 이름표는 고른 값을 그대로 말한다. */
  face?: string;
}) {
  const [open, setOpen] = useState(false);
  const text = options.find((option) => option.id === value)?.label ?? empty ?? label;
  return (
    <Dropdown isOpen={open} onOpenChange={setOpen}>
      <DropdownTrigger
        aria-label={`${label} ${text}`}
        className={cx(
          "flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-border-button-default bg-background-primary-default px-2.5 text-body-medium text-text-primary transition-colors duration-150 hover:bg-background-primary-hover max-sm:h-10",
          className,
        )}
      >
        {face ?? text}
        <ChevronDown className="size-4 opacity-70" aria-hidden />
      </DropdownTrigger>
      <DropdownPopover aria-label={label} placement="bottom start" variant="compact" className="min-w-40">
        <DropdownGroup>
          {options.map((option) => (
            <DropdownItem
              key={option.id}
              selected={option.id === value}
              onSelect={() => {
                setOpen(false);
                onPick(option.id);
              }}
            >
              {option.label}
            </DropdownItem>
          ))}
        </DropdownGroup>
      </DropdownPopover>
    </Dropdown>
  );
}

/** 화면 안 탭(머리에 끼우는 쪽이 없을 때). */
export function PillTabs<T extends string>({ label, items, value, onPick }: {
  label: string;
  items: readonly { id: T; label: string }[];
  value: T;
  onPick: (id: T) => void;
}) {
  return (
    <div role="tablist" aria-label={label} className="min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div className="relative inline-flex w-max items-center gap-1">
        {items.map((item) => {
          const on = item.id === value;
          return (
            <button
              key={item.id}
              id={`bm-erp-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`bm-erp-panel-${item.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => onPick(item.id)}
              className={cx(
                "relative z-10 flex h-[30px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-body-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring max-sm:h-10",
                on ? "bg-pill-tab-blue-selected-background text-accent-500" : "text-text-secondary hover:bg-pill-tab-blue-hover-background",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** 되돌릴 수 없는 일 앞의 확인 창. 두 번 눌러도 한 번만 부른다. */
export function Confirm({ open, title, yes, no = "취소", danger = false, busy = false, blocked = false, onYes, onClose, children }: {
  open: boolean;
  title: string;
  yes: string;
  no?: string;
  danger?: boolean;
  busy?: boolean;
  /** 하는 단추만 잠근다(그만두기는 된다). */
  blocked?: boolean;
  onYes: () => void | Promise<void>;
  onClose: () => void;
  children: ReactNode;
}) {
  const running = useRef(false);
  const [pressed, setPressed] = useState(false);
  const locked = busy || pressed;
  const confirm = async () => {
    if (running.current || busy || blocked) return;
    running.current = true;
    setPressed(true);
    try {
      await onYes();
    } finally {
      running.current = false;
      setPressed(false);
    }
  };
  return (
    <Modal
      isOpen={open}
      onOpenChange={(next) => {
        if (!next && !running.current && !busy) onClose();
      }}
      isDismissable={!locked}
      isKeyboardDismissDisabled={locked}
      size="sm"
      aria-label={title}
    >
      <ModalHeader title={title} closeLabel="닫기" className={PHONE_CLOSE} />
      <ModalBody>
        <div className="break-keep text-body-regular text-text-primary">{children}</div>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" disabled={locked} className="max-sm:h-10" onClick={onClose}>
          {no}
        </Button>
        <Button variant={danger ? "danger" : "primary"} disabled={locked || blocked} className="max-sm:h-10" onClick={() => void confirm()}>
          {yes}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
