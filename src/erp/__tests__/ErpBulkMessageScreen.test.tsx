// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { historyEmptyText } from "../../screen/history-helpers";
import * as erpEntry from "../index";

// ERP 새 화면을 진짜 useBulkState 로 돌리고 통신만 대역으로 바꾼다. 실제 발송은 없다.
// 고객 값은 모두 지어낸 것이다.

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const toasts = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn() }));
vi.mock("@wedly/ui-shared/design/toast", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  toast: toasts,
}));

const { ErpBulkMessageScreen } = erpEntry;

const SEND = "/api/bulk-message/send";
const PICK = 'input[aria-label="시험회사 가 고르기"]';
const ORIGINAL = "필요한 서류를 이번 주 안에 보내 주세요.";
const CONVERTED = "서류를 이번 주 안에 보내 주세요. 답은 이 채팅방에 남겨 주세요.";

const TARGET = {
  rowId: "row-1",
  companyName: "시험회사 가",
  representative: "시험대표",
  phone: "끝자리 0001",
  statuses: ["진행"],
  manager: "시험담당",
  contractDate: "2026-12-01",
  refundedAt: "",
  sendable: true,
  excludeReason: "",
  email: "",
  emailSource: "",
  bizNo: "",
  emailSendable: false,
  emailExcludeReason: "이메일 없음",
};

const PROGRESS = {
  status: "done",
  total: 1,
  sent: 1,
  failed: 0,
  error: "",
  stalled: false,
  failedRows: [],
  recipients: [],
  channelChat: true,
  channelEmail: false,
  emailStatus: "",
  emailSent: 0,
  emailFailed: 0,
  stopRequested: false,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const targetsOk = () => json({ success: true, data: { targets: [TARGET], managers: ["시험담당"], lockedToMe: false } });
const historyOk = () => json({ success: true, data: { rows: [] } });
let targetsReply = targetsOk;
let historyReply = historyOk;
let progressReply: Record<string, unknown> = PROGRESS;
let testSendReply = () => json({ success: true, data: { chatId: "chat-1", alimtalk: true, left: 6 } });
let testEmailReply = () => json({ success: true, data: { id: "mail-1", to: "tester@example.com", left: 5 } });

const MAIL_BODY = {
  subject: "서류 안내",
  preheader: "서류를 보내 주세요",
  greeting: "안녕하세요",
  conclusion: "서류를 보내 주세요.",
  conclusion_sub: "",
  facts: [],
  sections: [],
  action: { what: "서류 보내기", when: "", how: "", button_label: "확인" },
  closing: "감사합니다.",
  ad_sentences: [],
  needs_fill: [],
};

const fetchMock = vi.fn(async (...args: [input: RequestInfo | URL, init?: RequestInit]): Promise<Response> => {
  const url = String(args[0]);
  if (url === "/api/auth/me") return json({ name: "시험담당", email: "tester@example.com" });
  if (url === "/api/bulk-message/targets") return targetsReply();
  if (url === "/api/bulk-message/convert") return json({ success: true, data: { text: CONVERTED } });
  if (url === "/api/bulk-message/convert-email") return json({ success: true, data: { body: MAIL_BODY, factLock: { ok: true, missing: [], added: [] } } });
  if (url === "/api/bulk-message/preview-email") return json({ success: true, data: { html: "<p>미리보기</p>" } });
  if (url === "/api/bulk-message/test-send") return testSendReply();
  if (url === "/api/bulk-message/test-send-email") return testEmailReply();
  if (url === SEND) return json({ success: true, data: { jobId: "job-1", total: 1, chatTotal: 1 } });
  if (url === "/api/bulk-message/jobs/job-1") return json({ success: true, data: progressReply });
  if (url === "/api/bulk-message/jobs/job-1/stop") return json({ success: true, data: { stopped: true } });
  if (url.startsWith("/api/bulk-message/history?company=")) return json({ success: false, error: "시험용 실패" }, 500);
  if (url.startsWith("/api/bulk-message/history?")) return historyReply();
  return json({ success: false, error: "시험에 없는 통로" }, 404);
});

let host: HTMLDivElement;
let root: Root;

async function tick(ms = 0): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

async function waitFor(check: () => boolean, label: string, left = 150): Promise<void> {
  if (check()) return;
  if (left <= 0) throw new Error(`기다려도 안 보임: ${label}`);
  await tick(20);
  await waitFor(check, label, left - 1);
}

const shown = () => document.body.textContent ?? "";
const find = (selector: string, text: string) =>
  Array.from(document.querySelectorAll<HTMLElement>(selector)).find((el) => (el.textContent ?? "").trim() === text);
const callsTo = (path: string) => fetchMock.mock.calls.filter(([input]) => String(input) === path);
const sendCalls = () => fetchMock.mock.calls.filter(([input]) => /\/(send|test-send|test-send-email|resume)$/.test(String(input)));

async function clickOn(selector: string): Promise<void> {
  await waitFor(() => document.querySelector(selector) !== null, selector);
  await act(async () => {
    document.querySelector<HTMLElement>(selector)?.click();
  });
  await tick();
}

async function press(selector: string, text: string): Promise<void> {
  await waitFor(() => find(selector, text) !== undefined, text);
  await act(async () => {
    find(selector, text)?.click();
  });
  await tick();
}

const original = () => document.querySelector("textarea") as HTMLTextAreaElement;

async function typeOriginal(value: string): Promise<void> {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  await act(async () => {
    setter?.call(original(), value);
    original().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function mount(onOpenCompany?: (rowId: string) => void, onDirtyChange?: (dirty: boolean) => void): Promise<void> {
  host = document.body.appendChild(document.createElement("div"));
  await act(async () => {
    root = createRoot(host);
    root.render(<ErpBulkMessageScreen onOpenCompany={onOpenCompany} onDirtyChange={onDirtyChange} />);
  });
  await tick();
}

async function toStepTwo(): Promise<void> {
  await clickOn(PICK);
  await press("button", "안내문 만들러 가기");
  await waitFor(() => document.querySelector("textarea") !== null, "원문 칸");
}

async function toStepThree(): Promise<void> {
  await toStepTwo();
  await typeOriginal(ORIGINAL);
  await press("button", "안내문으로 바꾸기");
  await waitFor(() => find("button", "직접 고치기") !== undefined, "만든 안내문");
  await press("button", "발송 확인으로");
  await waitFor(() => shown().includes("보내기 전에 확인"), "3단계");
}

/** 단계 표시 속 지난 단계 이름 단추. */
async function backTo(name: string): Promise<void> {
  const button = Array.from(document.querySelectorAll<HTMLElement>('ol[aria-label="하는 순서"] button')).find((el) =>
    (el.textContent ?? "").endsWith(name),
  );
  await act(async () => {
    button?.click();
  });
  await tick();
}

beforeEach(() => {
  targetsReply = targetsOk;
  historyReply = historyOk;
  progressReply = PROGRESS;
  testSendReply = () => json({ success: true, data: { chatId: "chat-1", alimtalk: true, left: 6 } });
  testEmailReply = () => json({ success: true, data: { id: "mail-1", to: "tester@example.com", left: 5 } });
  fetchMock.mockClear();
  toasts.error.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("CSS", { escape: (value: string) => value });
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  document.body.innerHTML = "";
  sessionStorage.clear();
  window.location.hash = "";
  vi.unstubAllGlobals();
});

describe("ERP 새 화면 — 탭과 단계", () => {
  it("탭을 옮겨도 쓰던 글이 남는다", async () => {
    await mount();
    await toStepTwo();
    await typeOriginal("다녀와도 남아 있어야 하는 글입니다.");
    await press('[role="tab"]', "보낸 기록");
    await press('[role="tab"]', "사용 방법");
    await press('[role="tab"]', "보내기");
    expect(original().value).toBe("다녀와도 남아 있어야 하는 글입니다.");
  });

  it("열고 단계·탭을 옮기는 동안 발송 통로를 부르지 않는다", async () => {
    await mount();
    expect(sendCalls()).toHaveLength(0);
    await toStepThree();
    await press('[role="tab"]', "보낸 기록");
    await press('[role="tab"]', "보내기");
    await backTo("받을 분 고르기");
    expect(document.querySelector<HTMLInputElement>(PICK)?.checked).toBe(true);
    await press("button", "안내문 만들러 가기");
    expect(original().value).toBe(ORIGINAL);
    expect(sendCalls()).toHaveLength(0);
  });

  it("#history 로 열면 「보낸 기록」 탭이고 화살표 키로 탭을 옮긴다", async () => {
    window.location.hash = "#history";
    await mount();
    const selected = () => document.querySelector('[role="tab"][aria-selected="true"]')?.textContent;
    expect(selected()).toBe("보낸 기록");
    await act(async () => {
      find('[role="tab"]', "보낸 기록")?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(selected()).toBe("사용 방법");
  });
});

describe("ERP 새 화면 — 막는 조건과 확인 창", () => {
  it("막힐 때 까닭 글이 보이고 발송 단추가 잠긴다", async () => {
    await mount();
    await waitFor(() => document.querySelector(PICK) !== null, "받을 분 줄");
    await press("button", "안내문 만들러 가기");
    expect(toasts.error).toHaveBeenLastCalledWith("받을 분을 먼저 골라 주세요.");

    await toStepTwo();
    await press("button", "발송 확인으로");
    expect(toasts.error).toHaveBeenLastCalledWith("원문을 안내문으로 먼저 바꿔 주세요.");

    await typeOriginal(ORIGINAL);
    await press("button", "안내문으로 바꾸기");
    await waitFor(() => find("button", "직접 고치기") !== undefined, "만든 안내문");
    await press("button", "발송 확인으로");
    await waitFor(() => shown().includes("「안내 내용」을 골라 주세요."), "잠긴 까닭");
    expect((find("button", "1명에게 발송하기") as HTMLButtonElement).disabled).toBe(true);
  });

  it("확인 창의 「1명에게 보내기」를 눌러야만 한 번 발송한다", async () => {
    await mount();
    await toStepThree();
    await clickOn('button[aria-label^="안내 내용"]');
    await press("button", "서류 준비 안내");

    await press("button", "1명에게 발송하기");
    await waitFor(() => shown().includes("정말 보낼까요?"), "확인 창");
    expect(callsTo(SEND)).toHaveLength(0);
    await press('[role="dialog"] button', "취소");
    expect(callsTo(SEND)).toHaveLength(0);

    await press("button", "1명에게 발송하기");
    await press('[role="dialog"] button', "1명에게 보내기");
    await waitFor(() => callsTo(SEND).length > 0, "발송");
    expect(callsTo(SEND)).toHaveLength(1);
    const body = JSON.parse(String(callsTo(SEND)[0][1]?.body)) as { recipients: { rowId: string }[] };
    expect(body.recipients.map((one) => one.rowId)).toEqual(["row-1"]);
  });
});

async function sendOnce(): Promise<void> {
  await toStepThree();
  await clickOn('button[aria-label^="안내 내용"]');
  await press("button", "서류 준비 안내");
  await press("button", "1명에게 발송하기");
  await press('[role="dialog"] button', "1명에게 보내기");
  await waitFor(() => callsTo(SEND).length > 0, "발송");
}

describe("ERP 새 화면 — 발송 중단", () => {
  it("채널톡·알림톡만 보내는 중에도 「발송 중단」으로 멈춘다", async () => {
    progressReply = { ...PROGRESS, status: "running", total: 3, sent: 1 };
    await mount();
    await sendOnce();
    await press("button", "발송 중단");
    await waitFor(() => shown().includes("발송을 중단할까요?"), "확인 창");
    expect(shown()).toContain("이미 나간 안내는 되돌릴 수 없습니다.");
    expect(callsTo("/api/bulk-message/jobs/job-1/stop")).toHaveLength(0);
    progressReply = { ...PROGRESS, status: "interrupted", total: 3, sent: 1, stopRequested: true };
    await press('[role="dialog"] button', "발송 중단");
    await waitFor(() => shown().includes("발송을 멈췄습니다"), "멈춤");
    expect(callsTo("/api/bulk-message/jobs/job-1/stop")).toHaveLength(1);
    await waitFor(() => find("button", "이어보내기") !== undefined, "이어보내기");
  });

  it("다 보낸 뒤에는 「발송 중단」이 없다", async () => {
    await mount();
    await sendOnce();
    await waitFor(() => find("button", "새 발송 시작") !== undefined, "새 발송 시작");
    expect(find("button", "발송 중단")).toBeUndefined();
  });
});

describe("ERP 새 화면 — 떠나면 사라지는 것 알림", () => {
  const told = vi.fn<(dirty: boolean) => void>();
  const calls = () => told.mock.calls.map(([dirty]) => dirty);
  beforeEach(() => told.mockClear());

  it("열기만 하면 부르지 않고, 받는 분을 고르면 true, 다 빼면 false 다", async () => {
    await mount(undefined, told);
    await waitFor(() => document.querySelector(PICK) !== null, "받을 분 줄");
    expect(calls()).toEqual([]);
    await clickOn(PICK);
    expect(calls()).toEqual([true]);
    await clickOn(PICK);
    expect(calls()).toEqual([true, false]);
  });

  it("받는 분을 빼도 적던 글이 남으면 true 이고, 글까지 비워야 false 다", async () => {
    await mount(undefined, told);
    await toStepTwo();
    await typeOriginal(ORIGINAL);
    await backTo("받을 분 고르기");
    await clickOn(PICK);
    expect(calls()).toEqual([true]);
    await clickOn(PICK);
    await press("button", "안내문 만들러 가기");
    await typeOriginal("");
    await backTo("받을 분 고르기");
    await clickOn(PICK);
    expect(calls()).toEqual([true, false]);
  });

  it("다 보내면 false 다", async () => {
    await mount(undefined, told);
    await sendOnce();
    await waitFor(() => calls().at(-1) === false, "보낸 뒤 false");
    expect(calls()).toEqual([true, false]);
  });

  it("적던 것이 있는 채로 화면이 사라지면 false 를 알린다", async () => {
    await mount(undefined, told);
    await clickOn(PICK);
    await act(async () => root.unmount());
    expect(calls()).toEqual([true, false]);
  });
});

describe("ERP 새 화면 — 업체별 기록", () => {
  const COMPANY = {
    key: "b:1112223330",
    companyName: "시험회사 가",
    representative: "시험대표",
    phone: "끝자리 0001",
    email: "",
    count: 2,
    lastReceivedAt: "2026-12-30T01:00:00.000Z",
    lastSignal: "",
  };
  const openCompanies = async (company: object, onOpenCompany: (rowId: string) => void) => {
    historyReply = () => json({ success: true, data: { rows: [company] } });
    await mount(onOpenCompany);
    await press('[role="tab"]', "보낸 기록");
    await press("button", "업체별");
    await waitFor(() => find("table button", "시험회사 가") !== undefined, "업체 줄");
  };
  const detailCalls = () => fetchMock.mock.calls.filter(([input]) => String(input).includes("/history?company="));

  it("줄을 누르면 그 업체의 상세를 열고, 「N건」은 받은 안내를 연다", async () => {
    const onOpenCompany = vi.fn();
    await openCompanies({ ...COMPANY, sourceRowId: "row-1" }, onOpenCompany);
    await press("table button", "시험회사 가");
    expect(onOpenCompany.mock.calls).toEqual([["row-1"]]);
    expect(detailCalls()).toHaveLength(0);
    await press("table button", "2건");
    await waitFor(() => detailCalls().length > 0, "받은 안내");
    expect(onOpenCompany).toHaveBeenCalledTimes(1);
  });

  it("고객 자료와 이어지지 않은 줄은 받은 안내를 연다", async () => {
    const onOpenCompany = vi.fn();
    await openCompanies({ ...COMPANY, sourceRowId: "" }, onOpenCompany);
    await press("table button", "시험회사 가");
    await waitFor(() => detailCalls().length > 0, "받은 안내");
    expect(onOpenCompany).not.toHaveBeenCalled();
  });
});

describe("ERP 새 화면 — 읽기 실패", () => {
  it("받을 분을 못 읽으면 빈 목록이 아니라 실패 안내와 다시 시도가 보인다", async () => {
    targetsReply = () => json({ success: false, error: "시험용 실패" }, 500);
    await mount();
    await waitFor(() => shown().includes("받을 분 목록을 불러오지 못했습니다"), "실패 안내");
    expect(shown()).toContain("받을 분 -곳");
    expect(shown()).not.toContain("맞는 고객이 없습니다.");
    expect(find("button", "다시 불러오기")?.tagName).toBe("BUTTON");
  });

  it("보낸 기록을 못 읽으면 「없음」이 아니라 실패 안내와 다시 시도가 보인다", async () => {
    historyReply = () => json({ success: false, error: "시험용 실패" }, 500);
    await mount();
    await press('[role="tab"]', "보낸 기록");
    await waitFor(() => shown().includes("기록을 불러오지 못했어요"), "실패 안내");
    expect(shown()).not.toContain(historyEmptyText("jobs", "").title);
    expect(find("button", "다시 시도")?.tagName).toBe("BUTTON");
  });
});

describe("ERP 새 화면 — 남은 시험 발송 횟수", () => {
  const MAIL_TARGET = { ...TARGET, email: "rep@example.com", emailSendable: true, emailExcludeReason: "" };
  const withQuota = (testSend?: { cap: number; left: number }) => () =>
    json({
      success: true,
      data: { targets: [MAIL_TARGET], managers: ["시험담당"], lockedToMe: false, ...(testSend ? { testSend } : {}) },
    });
  const buttonStarting = (prefix: string) =>
    Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find((el) => (el.textContent ?? "").trim().startsWith(prefix));
  const chatButton = () => buttonStarting("내 번호로 시험 발송");
  const mailButton = () => buttonStarting("내 메일로 시험 발송");
  const labels = () => [chatButton()?.textContent?.trim(), mailButton()?.textContent?.trim()];
  const locked = () => [chatButton()?.disabled, mailButton()?.disabled];

  /** 「둘 다」로 2단계까지 가서 알림톡·이메일 시험 발송 단추가 함께 보이게 한다. */
  async function toBothPreview(testSend?: { cap: number; left: number }): Promise<void> {
    targetsReply = withQuota(testSend);
    await mount();
    await press('[role="radio"]', "둘 다");
    await toStepTwo();
    await typeOriginal(ORIGINAL);
    await press("button", "안내문으로 바꾸기");
    await waitFor(() => find("button", "직접 고치기") !== undefined, "만든 안내문");
    await waitFor(() => mailButton() !== undefined, "이메일 시험 발송 단추");
  }

  async function sendTestAlimtalk(): Promise<void> {
    await act(async () => {
      chatButton()?.click();
    });
    await waitFor(() => document.querySelector('[role="dialog"] input[type="tel"]') !== null, "시험 발송 창");
    const phone = document.querySelector('[role="dialog"] input[type="tel"]') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    await act(async () => {
      setter?.call(phone, "0000");
      phone.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press('[role="dialog"] button', "알림톡으로 시험 발송");
    await waitFor(() => shown().includes("보냈어요. 카카오톡"), "알림톡 시험 발송 완료");
    await press('[role="dialog"] button', "닫기");
  }

  async function sendTestMail(done: string): Promise<void> {
    await act(async () => {
      mailButton()?.click();
    });
    await waitFor(() => shown().includes(done), done);
  }

  it("서버가 주면 두 단추에 남은 수가 보이고, 알림톡·이메일을 보낼 때마다 함께 줄어든다", async () => {
    await toBothPreview({ cap: 10, left: 7 });
    expect(labels()).toEqual(["내 번호로 시험 발송 (7번 남음)", "내 메일로 시험 발송 (7번 남음)"]);
    expect(shown()).not.toContain("번까지입니다.");

    await sendTestAlimtalk();
    expect(labels()).toEqual(["내 번호로 시험 발송 (6번 남음)", "내 메일로 시험 발송 (6번 남음)"]);

    await sendTestMail("보냈어요. 내 메일함");
    expect(labels()).toEqual(["내 번호로 시험 발송 (5번 남음)", "내 메일로 시험 발송 (5번 남음)"]);
  });

  it("0번이면 두 단추가 잠기고 하루 한도 글이 보인다", async () => {
    await toBothPreview({ cap: 3, left: 0 });
    expect(labels()).toEqual(["내 번호로 시험 발송 (0번 남음)", "내 메일로 시험 발송 (0번 남음)"]);
    expect(locked()).toEqual([true, true]);
    expect(shown()).toContain("시험 발송은 하루 3번까지입니다.");
    expect(sendCalls()).toHaveLength(0);
  });

  it("마지막 한 번을 보내면 바로 잠긴다", async () => {
    testEmailReply = () => json({ success: true, data: { id: "mail-1", to: "tester@example.com", left: 0 } });
    await toBothPreview({ cap: 10, left: 1 });
    expect(locked()).toEqual([false, false]);
    await sendTestMail("보냈어요. 내 메일함");
    expect(locked()).toEqual([true, true]);
    expect(shown()).toContain("시험 발송은 하루 10번까지입니다.");
  });

  it("서버가 남은 수를 안 주면 지금 글 그대로이고 잠그지 않는다", async () => {
    await toBothPreview();
    const before = ["내 번호로 시험 발송 (하루 10번)", "내 메일로 시험 발송"];
    expect(labels()).toEqual(before);
    await sendTestMail("보냈어요. 내 메일함");
    expect(labels()).toEqual(before);
    expect(locked()).toEqual([false, false]);
    expect(shown()).not.toContain("번까지입니다.");
  });

  it("나중 목록 답에 남은 수가 없으면 직전 값을 그대로 둔다", async () => {
    await toBothPreview({ cap: 10, left: 7 });
    targetsReply = withQuota();
    await backTo("받을 분 고르기");
    const search = document.querySelector('input[aria-label="받을 분 찾기"]') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    await act(async () => {
      setter?.call(search, "시험");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await waitFor(() => callsTo("/api/bulk-message/targets").length === 2, "다시 읽기");
    await waitFor(() => document.querySelector(PICK) !== null, "받을 분 줄");
    await press("button", "안내문 만들러 가기");
    await waitFor(() => chatButton() !== undefined, "알림톡 시험 발송 단추");
    expect(chatButton()?.textContent?.trim()).toBe("내 번호로 시험 발송 (7번 남음)");
  });

  it("원문을 고친 직후에는 옛 원문으로 만든 이메일로 3단계에 가지 않는다", async () => {
    targetsReply = withQuota();
    await mount();
    await press('[role="radio"]', "이메일");
    await toStepTwo();
    await typeOriginal(ORIGINAL);
    await press("button", "안내문으로 바꾸기");
    await waitFor(() => mailButton() !== undefined, "이메일 시험 발송 단추");
    await typeOriginal(`${ORIGINAL} 서류 마감일이 바뀌었습니다.`);
    await press("button", "발송 확인으로");
    expect(shown()).toContain("원문이 바뀌었어요. 이메일 안내문을 다시 만든 뒤에 눌러 주세요");
    expect(shown()).not.toContain("보내기 전에 확인");
  });

  it("이메일 시험 발송이 하루 한도에 걸리면 같은 글로 알린다", async () => {
    testEmailReply = () => json({ success: false, error: "시험 발송은 하루 10건까지예요. 내일 다시 시도해 주세요." }, 429);
    await toBothPreview();
    await sendTestMail("시험 발송에 실패했습니다");
    expect(shown()).toContain("시험 발송은 하루 10번까지입니다.");
    expect(shown()).not.toContain("10건까지예요");
  });
});

describe("내보내기", () => {
  it("지금 진입점의 내보내기 목록은 그대로이고 새 화면은 새 진입점에만 있다", () => {
    const lines = readFileSync(join(__dirname, "../../index.ts"), "utf8")
      .split("\n")
      .filter((line) => line.startsWith("export"))
      .map((line) => line.split("//")[0].trim());
    expect(lines).toEqual([
      'export { default as BulkMessageScreen } from "./screen/BulkMessageScreen";',
      'export { BulkMessageManual } from "./screen/BulkMessageManual";',
      'export { MAX_RECIPIENTS, TEST_SEND_CAP_PARTNER, TEST_SEND_CAP_STAFF } from "./screen/limits";',
      'export * from "./rules";',
      'export { canProceedWithTargets } from "./screen/step1-helpers";',
      'export { testSendAllowed, conversionReady } from "./screen/step2-helpers";',
      'export { failureReasonOf, alimtalkBadgeOf, alimtalkFailedCountOf, canConfirmSend } from "./screen/step3-helpers";',
    ]);
    expect(Object.keys(erpEntry)).toEqual(["ErpBulkMessageScreen"]);
  });
});
