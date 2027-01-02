// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { historyEmptyText } from "../../screen/history-helpers";
import { EMAIL_SUBJECT_CHIP } from "../../screen/step2-helpers";
import * as erpEntry from "../index";
import * as labels from "../labels";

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
const historyOk: (url: string) => Response = () => json({ success: true, data: { rows: [] } });
let targetsReply = targetsOk;
let historyReply = historyOk;
const companyFail = () => json({ success: false, error: "시험용 실패" }, 500);
let companyReply = companyFail;
let jobDetailReply = () => json({ success: true, data: { recipients: [] } });
let timelineReply = () => json({ success: true, data: { items: [] } });
let chatReply = CONVERTED;
let progressReply: Record<string, unknown> = PROGRESS;
let progressGone = false;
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

let mailReply: typeof MAIL_BODY = MAIL_BODY;

const fetchMock = vi.fn(async (...args: [input: RequestInfo | URL, init?: RequestInit]): Promise<Response> => {
  const url = String(args[0]);
  if (url === "/api/auth/me") return json({ name: "시험담당", email: "tester@example.com" });
  if (url === "/api/bulk-message/targets") return targetsReply();
  if (url === "/api/bulk-message/convert") return json({ success: true, data: { text: chatReply } });
  if (url === "/api/bulk-message/convert-email") return json({ success: true, data: { body: mailReply, factLock: { ok: true, missing: [], added: [] } } });
  if (url === "/api/bulk-message/preview-email") return json({ success: true, data: { html: "<p>미리보기</p>" } });
  if (url === "/api/bulk-message/test-send") return testSendReply();
  if (url === "/api/bulk-message/test-send-email") return testEmailReply();
  if (url === SEND) return json({ success: true, data: { jobId: "job-1", total: 1, chatTotal: 1 } });
  if (url === "/api/bulk-message/jobs/job-1" && progressGone) return json({ success: false, error: "시험용 없음" }, 404);
  if (url === "/api/bulk-message/jobs/job-1") return json({ success: true, data: progressReply });
  if (url === "/api/bulk-message/jobs/job-1/stop") return json({ success: true, data: { stopped: true } });
  if (url === "/api/bulk-message/jobs/job-1/resume") return json({ success: true, data: { jobId: "job-1", pending: 2 } });
  if (url.startsWith("/api/bulk-message/history?company=")) return companyReply();
  if (url.startsWith("/api/bulk-message/history?")) return historyReply(url);
  if (url.startsWith("/api/bulk-message/history/jobs/job-9/timeline?")) return timelineReply();
  if (url === "/api/bulk-message/history/jobs/job-9") return jobDetailReply();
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
  progressGone = false;
  companyReply = companyFail;
  jobDetailReply = () => json({ success: true, data: { recipients: [] } });
  timelineReply = () => json({ success: true, data: { items: [] } });
  chatReply = CONVERTED;
  mailReply = MAIL_BODY;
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

// 2026-12-31 독립 리뷰 지적 — 길을 바꾼 뒤의 광고 낱말, 신호 낱말, 채운 값, 발송 현황, 인원, 직접 입력.
describe("ERP 새 화면 — 리뷰 지적", () => {
  const MAIL_TARGET = { ...TARGET, email: "owner@example.com", emailSendable: true, emailExcludeReason: "" };
  const SECOND = { ...TARGET, rowId: "row-2", companyName: "시험회사 나", phone: "끝자리 0002" };
  const targetsWith = (...targets: (typeof TARGET)[]) => () =>
    json({ success: true, data: { targets, managers: ["시험담당"], lockedToMe: false } });
  const AD_TEXT = "이번 혜택 서류를 이번 주 안에 보내 주세요.";
  const AT = "2026-12-31T00:00:00.000Z";
  const PERSON = {
    id: "r-1",
    companyName: "시험회사 가",
    representative: "시험대표",
    phone: "끝자리 0001",
    email: "o***@example.com",
    status: "sent",
    alimtalkStatus: "sent",
    viewedAt: null as string | null,
    emailStatus: "sent",
    emailSentAt: AT as string | null,
    emailDeliveredAt: null as string | null,
    emailViewedAt: null as string | null,
  };
  const MAIL_JOB = { ...PROGRESS, channelChat: false, channelEmail: true, status: "done", sent: 0, emailStatus: "done", emailSent: 1 };
  const mailTest = () => find("button", "내 메일로 시험 발송");
  const dialogText = () => document.querySelector('[role="dialog"]')?.textContent ?? "";

  async function typeInto(selector: string, value: string): Promise<void> {
    await waitFor(() => document.querySelector(selector) !== null, selector);
    const input = document.querySelector(selector) as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    await act(async () => {
      setter?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  async function convert(value: string, made: () => boolean): Promise<void> {
    await waitFor(() => document.querySelector("textarea") !== null, "원문 칸");
    await typeOriginal(value);
    await press("button", "안내문으로 바꾸기");
    await waitFor(made, "만든 안내문");
  }

  const toConfirm = async () => {
    await press("button", "발송 확인으로");
    await waitFor(() => shown().includes("보내기 전에 확인"), "3단계");
  };

  /** 지금 고른 사람 그대로 이메일 안내문을 만든다. */
  async function makeMail(): Promise<void> {
    await press("button", "안내문 만들러 가기");
    await convert(ORIGINAL, () => mailTest() !== undefined);
  }

  async function sendMailOnce(): Promise<void> {
    targetsReply = targetsWith(MAIL_TARGET);
    await mount();
    await press('[role="radio"]', "이메일");
    await clickOn(PICK);
    await makeMail();
    await toConfirm();
    await press("button", "1명에게 발송하기");
    await press('[role="dialog"] button', "1명에게 보내기");
    await waitFor(() => callsTo(SEND).length > 0, "발송");
  }

  /** 고른 분을 검색으로 화면에서 감춘다 — 감춘 분은 고른 명단에 그대로 남는다. */
  async function hideList(): Promise<void> {
    targetsReply = targetsWith();
    await typeInto('input[aria-label="받을 분 찾기"]', "없는 이름");
    await waitFor(() => document.querySelector(PICK) === null && !shown().includes("불러오는 중"), "빈 목록");
  }

  it("알림톡에서 광고 낱말이 나온 뒤 이메일로 바꿔 깨끗하게 만들면 발송 확인이 열린다", async () => {
    targetsReply = targetsWith(MAIL_TARGET);
    chatReply = AD_TEXT;
    await mount();
    await clickOn(PICK);
    await press("button", "안내문 만들러 가기");
    await convert("혜택 서류를 이번 주 안에 보내 주세요.", () => find("button", "직접 고치기") !== undefined);
    expect(shown()).toContain("광고로 읽힐 수 있는 낱말이 있습니다");
    await backTo("받을 분 고르기");
    await press('[role="radio"]', "이메일");
    await makeMail();
    expect(shown()).not.toContain("광고로 읽힐 수 있는 낱말이 있습니다");
    await toConfirm();
  });

  it("알림톡 안내문에 광고 낱말이 있으면 계속 알려 준다", async () => {
    chatReply = AD_TEXT;
    await mount();
    await toStepTwo();
    await convert(ORIGINAL, () => find("button", "직접 고치기") !== undefined);
    expect(shown()).toContain("광고로 읽힐 수 있는 낱말이 있습니다");
    expect(shown()).toContain("혜택. 정보성 안내로 보내려면");
  });

  const HISTORY_JOB = {
    id: "job-9",
    createdAt: AT,
    finishedAt: null,
    senderName: "시험담당",
    senderEmail: "tester@example.com",
    sourceApp: "erp",
    channel: "both",
    title: "서류 안내",
    status: "done",
    total: 2,
    sent: 2,
    chatViewed: 1,
    emailSent: 2,
    delivered: 2,
    viewed: 1,
    bounced: 0,
  };
  const rowText = (table: string, name: string) =>
    Array.from(document.querySelectorAll(`table[aria-label="${table}"] tbody tr`)).find((row) => (row.textContent ?? "").includes(name))
      ?.textContent ?? "";

  async function openJob(): Promise<void> {
    window.location.hash = "#history";
    historyReply = () => json({ success: true, data: { rows: [HISTORY_JOB] } });
    const line = { ...PERSON, chatSignal: "", emailSignal: "", companyKey: "k-1", hasMail: true, eventCount: 2 };
    jobDetailReply = () =>
      json({
        success: true,
        data: {
          recipients: [
            { ...line, id: "r-1", companyName: "메일회사", emailSignal: "확인함" },
            { ...line, id: "r-2", companyName: "톡회사", chatSignal: "열어 봄" },
          ],
        },
      });
    await mount();
    await clickOn('table[aria-label="보낸 일별 기록"] tbody tr');
    await waitFor(() => rowText("받은 분", "메일회사") !== "", "받은 분");
  }

  async function openTimeline(): Promise<void> {
    await press('table[aria-label="받은 분"] button', "기록 2건");
    await waitFor(() => dialogText().includes("받는 주소"), "흐름 창");
  }

  it("보낸 일별 표 아래에 이메일의 「열어 봄」이 무엇을 세는지 알린다", async () => {
    window.location.hash = "#history";
    historyReply = () => json({ success: true, data: { rows: [HISTORY_JOB] } });
    await mount();
    await waitFor(() => rowText("보낸 일별 기록", "서류 안내") !== "", "보낸 줄");
    expect(shown()).toContain("이메일의 「열어 봄」은 메일 안의 첨부·단추·「브라우저에서 보기」를 누른 분만 셉니다.");
  });

  it("발송 상세에서 이메일은 「열어 봄」, 알림톡·채팅은 「확인」이다", async () => {
    await openJob();
    expect(rowText("받은 분", "메일회사")).toContain("열어 봄");
    expect(rowText("받은 분", "메일회사")).not.toContain("확인함");
    expect(rowText("받은 분", "톡회사")).toContain("확인");
    expect(rowText("받은 분", "톡회사")).not.toContain("열어 봄");
  });

  it("흐름 창의 기록과 안내도 「열어 봄」이다", async () => {
    timelineReply = () => json({ success: true, data: { items: [{ at: AT, kind: "viewed", title: "확인함", detail: "" }] } });
    await openJob();
    await openTimeline();
    await waitFor(() => document.querySelector('ol[aria-label="받은 분의 기록"]') !== null, "기록 줄");
    expect(dialogText()).toContain("열어 봄");
    expect(dialogText()).not.toContain("확인함");
    expect(dialogText()).toContain("「열어 봄」은 받은 분이 메일 안의 첨부·단추·「브라우저에서 보기」를 눌렀을 때만 찍힙니다.");
  });

  it("빈 흐름 창의 안내도 「열어 봄」이다", async () => {
    await openJob();
    await openTimeline();
    await waitFor(() => dialogText().includes("아직 기록이 없어요"), "빈 기록");
    expect(dialogText()).toContain("도착·열어 봄 신호는");
  });

  it("업체별 「마지막 신호」도 같은 뜻이다", async () => {
    window.location.hash = "#history";
    const company = { representative: "시험대표", phone: "끝자리 0001", email: "o***@example.com", count: 1, lastReceivedAt: AT };
    historyReply = (url) =>
      json({
        success: true,
        data: {
          rows: url.includes("mode=companies")
            ? [
                { ...company, key: "a", companyName: "메일회사", lastSignal: "확인함" },
                { ...company, key: "b", companyName: "톡회사", lastSignal: "열어 봄" },
              ]
            : [],
        },
      });
    await mount();
    await press('[role="radio"]', "업체별");
    await waitFor(() => rowText("업체별 기록", "메일회사") !== "", "업체 줄");
    expect(rowText("업체별 기록", "메일회사")).toContain("열어 봄");
    expect(rowText("업체별 기록", "메일회사")).not.toContain("확인함");
    expect(rowText("업체별 기록", "톡회사")).toContain("확인");
    expect(rowText("업체별 기록", "톡회사")).not.toContain("열어 봄");
  });

  it("발송 현황의 받는 분 표도 같은 뜻이다", async () => {
    progressReply = {
      ...PROGRESS,
      channelEmail: true,
      emailStatus: "done",
      emailSent: 1,
      recipients: [{ ...PERSON, viewedAt: AT, emailDeliveredAt: AT, emailViewedAt: AT }],
    };
    await mount();
    await sendOnce();
    await waitFor(() => rowText("받는 사람별 결과", "시험회사 가") !== "", "받는 분 표");
    const cells = Array.from(document.querySelectorAll('table[aria-label="받는 사람별 결과"] tbody td')).map((cell) => cell.textContent);
    expect(cells).toContain("확인");
    expect(cells).toContain("열어 봄");
    expect(cells).not.toContain("확인함");
    expect(shown()).toContain("이메일 신호: 열어 봄은 메일 안의 첨부·단추·「브라우저에서 보기」를 누른 것");
  });

  it("늦게 오는 신호를 기다리는 글도 「열어 봄」이다", async () => {
    progressReply = { ...MAIL_JOB, recipients: [PERSON] };
    await sendMailOnce();
    await waitFor(() => shown().includes("초 더 기다리는 중"), "기다림");
    expect(shown()).toContain("도착·열어 봄 신호를");
  });

  it("채운 [확인 필요] 값이 제목·미리보기 문구에 보이고 그대로 보낸다", async () => {
    targetsReply = targetsWith(MAIL_TARGET);
    mailReply = { ...MAIL_BODY, subject: "[확인 필요: 요일]까지 서류 안내", preheader: "[확인 필요: 요일]까지 보내 주세요" };
    await mount();
    await press('[role="radio"]', "이메일");
    await clickOn(PICK);
    await makeMail();
    await typeInto('input[placeholder="예: 1월 8일까지"]', "금요일");
    await press("button", "채우기");
    const subject = `${EMAIL_SUBJECT_CHIP} 금요일까지 서류 안내`;
    expect(find("p", subject)?.textContent).toBe(subject);
    expect(find("p", "금요일까지 보내 주세요")?.textContent).toBe("금요일까지 보내 주세요");
    await toConfirm();
    expect(find("dd", subject)?.textContent).toBe(subject);
    expect(find("p", subject)?.textContent).toBe(subject);
    await press("button", "1명에게 발송하기");
    await press('[role="dialog"] button', "1명에게 보내기");
    await waitFor(() => callsTo(SEND).length > 0, "발송");
    const body = JSON.parse(String(callsTo(SEND)[0][1]?.body)) as { email: { subject: string; preheader: string } };
    expect(body.email.subject).toBe("금요일까지 서류 안내");
    expect(body.email.preheader).toBe("금요일까지 보내 주세요");
  });

  it("중단을 눌렀지만 아직 보내는 중이면 「멈추는 중입니다」, 멈춘 뒤에 「발송을 멈췄습니다」", async () => {
    progressReply = { ...PROGRESS, status: "running", total: 3, sent: 1 };
    await mount();
    await sendOnce();
    await press("button", "발송 중단");
    progressReply = { ...PROGRESS, status: "running", total: 3, sent: 1, stopRequested: true };
    await press('[role="dialog"] button', "발송 중단");
    await waitFor(() => shown().includes("멈추는 중입니다"), "멈추는 중");
    expect(shown()).not.toContain("발송을 멈췄습니다");
    expect(find("button", "이어보내기")).toBeUndefined();
    expect(shown()).not.toContain("이어서 보내면");
    progressReply = { ...PROGRESS, status: "interrupted", total: 3, sent: 1, stopRequested: true };
    await waitFor(() => shown().includes("발송을 멈췄습니다"), "멈춤");
    expect(find("button", "이어보내기")?.textContent).toBe("이어보내기");
    expect(shown()).toContain("이어서 보내면 이미 받은 분은");
  });

  it("중단이 늦어 모두 나갔으면 끝난 발송으로 보인다", async () => {
    progressReply = { ...PROGRESS, stopRequested: true };
    await mount();
    await sendOnce();
    await waitFor(() => find("button", "새 발송 시작") !== undefined, "끝");
    await waitFor(() => shown().includes("보낸 기록에서 도착과") || shown().includes("발송을 멈췄습니다"), "결과 글");
    expect(shown()).toContain("1명 중 1명에게 보냈습니다");
    expect(shown()).not.toContain("발송을 멈췄습니다");
    expect(shown()).not.toContain("이어서 보내면");
  });

  it("이어보내기 단추가 없으면 이어보내기 글도 없다", async () => {
    progressReply = { ...PROGRESS, status: "failed", error: "시험용 오류" };
    await mount();
    await sendOnce();
    await waitFor(() => shown().includes("멈춘 까닭: 시험용 오류"), "멈춘 까닭");
    expect(find("button", "이어보내기")).toBeUndefined();
    expect(shown()).not.toContain("이어서 보내면");
  });

  it("이메일만 보낸 발송이 오류로 멈추면 「이어보내기」로 잇는다", async () => {
    progressReply = { ...MAIL_JOB, total: 3, emailStatus: "interrupted" };
    await sendMailOnce();
    await waitFor(() => shown().includes("발송이 멈췄습니다"), "멈춤");
    expect(shown()).toContain("이어서 보내면 이미 받은 분은");
    expect(callsTo("/api/bulk-message/jobs/job-1/resume")).toHaveLength(0);
    await press("button", "이어보내기");
    expect(callsTo("/api/bulk-message/jobs/job-1/resume")).toHaveLength(1);
  });

  it("이메일만 보낼 때 3단계 인원은 이메일을 받을 수 있는 분이다", async () => {
    targetsReply = targetsWith(MAIL_TARGET, SECOND);
    await mount();
    await clickOn(PICK);
    await clickOn('input[aria-label="시험회사 나 고르기"]');
    await hideList();
    await press('[role="radio"]', "이메일");
    await makeMail();
    await toConfirm();
    expect(find("dd", "1명")?.textContent).toBe("1명");
    expect(find("dd", "2명")).toBeUndefined();
    await press("button", "1명에게 발송하기");
    await waitFor(() => dialogText().includes("정말 보낼까요?"), "확인 창");
    expect(dialogText()).toContain("1명에게 안내를 보냅니다.");
    expect(find('[role="dialog"] button', "1명에게 보내기")?.textContent).toBe("1명에게 보내기");
  });

  it("이메일을 받을 수 있는 분이 없으면 발송 단추가 잠기고 까닭이 보인다", async () => {
    await mount();
    await clickOn(PICK);
    await hideList();
    await press('[role="radio"]', "이메일");
    await makeMail();
    await toConfirm();
    expect((find("button", "0명에게 발송하기") as HTMLButtonElement | undefined)?.disabled).toBe(true);
    expect(shown()).toContain("이메일을 받을 수 있는 분이 없습니다.");
  });

  /** 그 업체 줄의 「이메일 직접 입력」으로 주소를 넣는다. */
  async function putMail(company: string, email: string): Promise<void> {
    const line = () => Array.from(document.querySelectorAll("li")).find((item) => (item.textContent ?? "").includes(company));
    await waitFor(() => line() !== undefined, company);
    await act(async () => {
      Array.from(line()?.querySelectorAll<HTMLElement>("button") ?? []).find((el) => el.textContent === "이메일 직접 입력")?.click();
    });
    await typeInto(`input[aria-label="${company} 이메일"]`, email);
    await press("button", "넣기");
  }
  const checked = (company: string) => document.querySelector<HTMLInputElement>(`input[aria-label="${company} 고르기"]`)?.checked;

  it("알림톡만 보낼 때는 직접 넣은 주소만 남기고 고른 명단에 담지 않는다", async () => {
    targetsReply = targetsWith({ ...TARGET, phone: "", sendable: false, excludeReason: "번호 없음" }, SECOND);
    await mount();
    await putMail("시험회사 가", "first@example.com");
    expect(shown()).toContain("first@example.com");
    expect(shown()).not.toContain("자동으로 뺐습니다");
    await putMail("시험회사 나", "second@example.com");
    expect(shown()).toContain("second@example.com");
    expect(checked("시험회사 나")).toBe(false);
  });

  it("보내는 곳을 바꿔 빠진 분은 되돌리면 다시 골라지고, 알림도 사라진다(BM23)", async () => {
    targetsReply = targetsWith(TARGET, { ...MAIL_TARGET, rowId: "row-2", companyName: "시험회사 나" });
    await mount();
    await clickOn(PICK);
    await clickOn('input[aria-label="시험회사 나 고르기"]');
    expect(shown()).toContain("지금 고른 사람 2명");
    await press('[role="radio"]', "이메일");
    expect(shown()).toContain("지금 고른 사람 1명");
    expect(shown()).toContain("1명은 고른 명단에서 자동으로 뺐습니다");
    await press('[role="radio"]', "알림톡·채팅");
    expect(shown()).toContain("지금 고른 사람 2명");
    expect(checked("시험회사 가")).toBe(true);
    expect(shown()).not.toContain("자동으로 뺐습니다");
  });

  it("처음부터 고르지 않은 분은 보내는 곳을 오가도 골라지지 않는다", async () => {
    targetsReply = targetsWith(TARGET, { ...MAIL_TARGET, rowId: "row-2", companyName: "시험회사 나" });
    await mount();
    await clickOn('input[aria-label="시험회사 나 고르기"]');
    await press('[role="radio"]', "이메일");
    await press('[role="radio"]', "알림톡·채팅");
    expect(shown()).toContain("지금 고른 사람 1명");
    expect(checked("시험회사 가")).toBe(false);
  });

  it("되돌아와 손으로 뺀 분은 보내는 곳을 다시 오가도 골라지지 않는다", async () => {
    targetsReply = targetsWith(TARGET, { ...MAIL_TARGET, rowId: "row-2", companyName: "시험회사 나" });
    await mount();
    await clickOn(PICK);
    await press('[role="radio"]', "이메일");
    await press('[role="radio"]', "알림톡·채팅");
    expect(checked("시험회사 가")).toBe(true);
    await clickOn(PICK);
    await press('[role="radio"]', "이메일");
    await press('[role="radio"]', "알림톡·채팅");
    expect(checked("시험회사 가")).toBe(false);
  });

  it("발송을 시작한 뒤에는 빠졌던 분을 다시 담지 않는다", async () => {
    targetsReply = targetsWith(TARGET, { ...MAIL_TARGET, rowId: "row-2", companyName: "시험회사 나" });
    progressReply = MAIL_JOB;
    await mount();
    await clickOn(PICK);
    await clickOn('input[aria-label="시험회사 나 고르기"]');
    await press('[role="radio"]', "이메일");
    await makeMail();
    await toConfirm();
    await press("button", "1명에게 발송하기");
    await press('[role="dialog"] button', "1명에게 보내기");
    await waitFor(() => callsTo(SEND).length > 0, "발송");
    await waitFor(() => find("button", "새 발송 시작") !== undefined, "새 발송 시작");
    await press("button", "새 발송 시작");
    await waitFor(() => document.querySelector(PICK) !== null, "받을 분 목록");
    await press('[role="radio"]', "이메일");
    await press('[role="radio"]', "알림톡·채팅");
    expect(shown()).toContain("지금 고른 사람 0명");
  });

  it("보낸 기록이 사라져 1단계로 돌아와도 보내기 전에 빠졌던 분을 다시 담지 않는다", async () => {
    targetsReply = targetsWith(TARGET, { ...MAIL_TARGET, rowId: "row-2", companyName: "시험회사 나" });
    progressGone = true;
    await mount();
    await clickOn(PICK);
    await clickOn('input[aria-label="시험회사 나 고르기"]');
    await press('[role="radio"]', "이메일");
    await makeMail();
    await toConfirm();
    await press("button", "1명에게 발송하기");
    await press('[role="dialog"] button', "1명에게 보내기");
    await waitFor(() => callsTo(SEND).length > 0, "발송");
    await waitFor(() => document.querySelector(PICK) !== null, "받을 분 목록");
    await press('[role="radio"]', "알림톡·채팅");
    // 보낸 분(나)은 명단에 남고, 보내기 전에 빠진 분(가)만 돌아오지 않는다.
    expect(shown()).toContain("지금 고른 사람 1명");
    expect(checked("시험회사 나")).toBe(true);
    expect(checked("시험회사 가")).toBe(false);
  });

  it("이메일을 보내는 길에서는 직접 넣은 분을 고른 명단에 담는다", async () => {
    await mount();
    await press('[role="radio"]', "이메일");
    await putMail("시험회사 가", "first@example.com");
    expect(checked("시험회사 가")).toBe(true);
  });
});

describe("ERP 새 화면 — 승인 시안 모양과 글", () => {
  const MAIL_TARGET = { ...TARGET, email: "owner@example.com", emailSendable: true, emailExcludeReason: "" };
  const targetsWith = (targets: object[], lockedToMe = false) => () =>
    json({ success: true, data: { targets, managers: ["시험담당"], lockedToMe } });
  /** 이 컴퓨터 시각으로 만든 값 — 어느 시간대에서 돌려도 같은 글이 나온다. */
  const at = (day: number, hour: number, minute: number) => new Date(2026, 11, day, hour, minute).toISOString();
  const rowOf = (name: string) => Array.from(document.querySelectorAll("li")).find((item) => (item.textContent ?? "").includes(name))?.textContent ?? "";
  const bubbleFrom = () => document.querySelector('[role="group"][aria-label="고객이 받는 모습"] > p')?.textContent;

  // 해를 붙이는 기준이 「지금」이라 시계를 고정한다(타이머는 진짜 그대로 둔다).
  beforeEach(() => {
    vi.setSystemTime(new Date(2026, 11, 28, 12, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  async function toMailConfirm(preheader = MAIL_BODY.preheader): Promise<void> {
    targetsReply = targetsWith([MAIL_TARGET]);
    mailReply = { ...MAIL_BODY, preheader };
    await mount();
    await press('[role="radio"]', "이메일");
    await clickOn(PICK);
    await press("button", "안내문 만들러 가기");
    await waitFor(() => document.querySelector("textarea") !== null, "원문 칸");
    await typeOriginal(ORIGINAL);
    await press("button", "안내문으로 바꾸기");
    await waitFor(() => find("button", "내 메일로 시험 발송") !== undefined, "만든 안내문");
    await press("button", "발송 확인으로");
    await waitFor(() => shown().includes("보내기 전에 확인"), "3단계");
  }

  const checkLines = () => {
    const heading = Array.from(document.querySelectorAll("p")).find((el) => (el.textContent ?? "").startsWith("이메일 보내기 전 점검"));
    return Array.from(heading?.nextElementSibling?.querySelectorAll(":scope > li > span") ?? []);
  };

  it("BM02 지난 단계 동그라미에는 번호 대신 체크 그림이 있다", async () => {
    await mount();
    await toStepTwo();
    const circles = Array.from(document.querySelectorAll('ol[aria-label="하는 순서"] li')).map((item) =>
      Array.from(item.querySelectorAll('span[aria-hidden="true"]')).find((el) => el.className.includes("rounded-full")),
    );
    expect(circles.map((circle) => circle?.textContent)).toEqual(["", "2", "3"]);
    expect(circles.map((circle) => Boolean(circle?.querySelector("svg")))).toEqual([true, false, false]);
  });

  it("BM03 「보내는 곳」은 보이는 글 없이 이름표로만 남는다", async () => {
    await mount();
    expect(find("span", "보내는 곳")).toBeUndefined();
    expect(document.querySelectorAll('[role="radiogroup"][aria-label="보내는 곳"]')).toHaveLength(1);
  });

  it("BM04 담당 고르기는 단추 하나이고 첫 보기가 「모든 담당」이다", async () => {
    await mount();
    const button = () => document.querySelector<HTMLButtonElement>('button[aria-label^="담당 컨설턴트 "]');
    await waitFor(() => button() !== null, "담당 고르기");
    // 따로 붙은 글 없이 단추 하나. 이미 걸린 거르기(「내 고객」)는 단추에 그대로 보인다.
    expect(find("span", "담당 컨설턴트")).toBeUndefined();
    expect(button()?.textContent).toBe("내 고객");
    await act(async () => {
      button()?.click();
    });
    await tick();
    const choices = Array.from(document.querySelectorAll('[role="dialog"][aria-label="담당 컨설턴트"] button')).map((el) => el.textContent);
    expect(choices).toEqual(["모든 담당", "내 고객", "시험담당"]);
    await press('[role="dialog"] button', "모든 담당");
    expect(button()?.textContent).toBe("담당 컨설턴트");
    expect(button()?.getAttribute("aria-label")).toBe("담당 컨설턴트 모든 담당");
  });

  it("BM04 내 고객만 보는 분에게는 「담당 컨설턴트」 글과 까닭이 그대로 보인다", async () => {
    targetsReply = targetsWith([TARGET], true);
    await mount();
    await waitFor(() => shown().includes("내 고객만 볼 수 있어요"), "잠금 글");
    expect(find("span", "담당 컨설턴트")?.textContent).toBe("담당 컨설턴트");
    expect(document.querySelector('button[aria-label^="담당 컨설턴트 "]')).toBeNull();
  });

  it("BM05·BM20 올해(한국 날짜)가 아닌 날짜와 때에는 해를 붙인다", () => {
    const now = new Date("2026-06-15T03:00:00.000Z");
    expect(labels.shortDate("2026-12-28", now)).toBe("12.28");
    expect(labels.shortDate("2025-12-28", now)).toBe("2025.12.28");
    expect(labels.shortDate("2025.1.5", now)).toBe("2025.1.5");
    expect(labels.shortDate("11월 말", now)).toBe("11월 말");
    expect(labels.shortDate("", now)).toBe("");
    expect(labels.when(at(24, 14, 0), now)).toBe("12.24 오후 2:00");
    expect(labels.when(new Date(2025, 11, 24, 14, 0).toISOString(), now)).toBe("2025.12.24 오후 2:00");
    expect(labels.when("날짜 아님", now)).toBe("-");
    expect(labels.when("", now)).toBe("-");
    expect(labels.when(null, now)).toBe("-");
  });

  it("BM05·BM20 한국 시각 1월 1일 0시 30분에는 새해를 올해로 본다", () => {
    // 이 컴퓨터 시간대를 협정 세계시로 두면 같은 순간이 아직 전날이다 — 한국 날짜로 가르는지 본다.
    vi.stubEnv("TZ", "UTC");
    const newYear = new Date("2026-12-31T15:30:00.000Z");
    expect(newYear.getFullYear()).toBe(2026);
    vi.setSystemTime(newYear);
    expect(labels.shortDate("2027-01-01")).toBe("1.1");
    expect(labels.shortDate("2026-12-31")).toBe("2026.12.31");
    expect(labels.when(new Date(2027, 0, 1, 0, 30).toISOString())).toBe("1.1 오전 12:30");
    expect(labels.when(new Date(2026, 11, 31, 23, 0).toISOString())).toBe("2026.12.31 오후 11:00");
  });

  it("BM05 계약·환불 날짜는 「월.일」이고 날짜로 못 읽는 글은 그대로다", async () => {
    targetsReply = targetsWith([
      { ...TARGET, refundedAt: "2026-12-28" },
      { ...TARGET, rowId: "row-2", companyName: "시험회사 나", contractDate: "11월 말", refundedAt: "2026-13-40" },
      { ...TARGET, rowId: "row-3", companyName: "시험회사 다", contractDate: "" },
      { ...TARGET, rowId: "row-4", companyName: "시험회사 라", contractDate: "2025-12-01", refundedAt: "2025-12-28" },
    ]);
    await mount();
    await waitFor(() => rowOf("시험회사 다") !== "", "받을 분 줄");
    expect(rowOf("시험회사 가")).toContain("계약 12.1 · 진행");
    expect(rowOf("시험회사 가")).toContain("환불 12.28");
    expect(rowOf("시험회사 나")).toContain("계약 11월 말 · 진행");
    expect(rowOf("시험회사 나")).toContain("환불 2026-13-40");
    expect(rowOf("시험회사 다")).toContain("계약 - · 진행");
    expect(rowOf("시험회사 라")).toContain("계약 2025.12.1 · 진행");
    expect(rowOf("시험회사 라")).toContain("환불 2025.12.28");
  });

  it("BM10·BM24 미리보기 말풍선의 보낸 이름은 「위들리 채팅」이다(2·3단계)", async () => {
    await mount();
    await toStepTwo();
    await typeOriginal(ORIGINAL);
    await press("button", "안내문으로 바꾸기");
    await waitFor(() => find("button", "직접 고치기") !== undefined, "만든 안내문");
    expect(bubbleFrom()).toBe("위들리 채팅");
    await press("button", "발송 확인으로");
    await waitFor(() => shown().includes("보내기 전에 확인"), "3단계");
    expect(bubbleFrom()).toBe("위들리 채팅");
  });

  it("BM12 「직접 고치기」「고치기 끝」 단추에는 그림이 없다", async () => {
    await mount();
    await toStepTwo();
    await typeOriginal(ORIGINAL);
    await press("button", "안내문으로 바꾸기");
    await waitFor(() => find("button", "직접 고치기") !== undefined, "만든 안내문");
    expect(find("button", "직접 고치기")?.querySelector("svg")).toBeNull();
    await press("button", "직접 고치기");
    await waitFor(() => find("button", "고치기 끝") !== undefined, "고치는 중");
    expect(find("button", "고치기 끝")?.querySelector("svg")).toBeNull();
  });

  it("BM17 이메일 점검 아홉 줄은 시안의 말로 보인다", async () => {
    await toMailConfirm();
    expect(checkLines().map((line) => line.textContent)).toEqual(
      [
        "제목이 있습니다",
        "미리보기 문구가 있습니다",
        "[확인 필요] 빈칸이 없습니다",
        "사실 내용을 바꾸지 않았습니다",
        "광고 표현이 없습니다",
        "깨진 링크가 없습니다",
        "첨부파일이 없습니다",
        "수신 설정 링크와 수신 거부 표시가 들어갑니다",
        "보내는 주소를 확인했습니다",
      ].map((text) => `통과 ${text}`),
    );
  });

  it("BM17 안 된 줄은 까닭이 담긴 원래 글을 아랫글로 남기고 발송은 막힌 채다", async () => {
    await toMailConfirm("");
    const failed = checkLines()[1];
    expect(failed?.textContent).toContain("안 됨 미리보기 문구가 있습니다");
    expect(failed?.textContent).toContain("미리보기 문구 있음");
    expect(failed?.textContent).toContain("2단계에서 고치기");
    expect(checkLines()[0]?.textContent).toBe("통과 제목이 있습니다");
    expect((find("button", "1명에게 발송하기") as HTMLButtonElement | undefined)?.disabled).toBe(true);
  });

  const JOB = {
    id: "job-9",
    createdAt: at(24, 14, 0),
    finishedAt: null,
    senderName: "시험담당",
    senderEmail: "tester@example.com",
    sourceApp: "erp",
    channel: "both",
    title: "서류 안내",
    status: "done",
    total: 2,
    sent: 2,
    chatViewed: 1,
    emailSent: 2,
    delivered: 2,
    viewed: 1,
    bounced: 0,
  };
  const cellsOf = (table: string) =>
    Array.from(document.querySelectorAll(`table[aria-label="${table}"] tbody td`)).map((cell) => cell.textContent);

  it("BM20 보낸 일별 목록·받은 분·흐름 창의 때는 「월.일 오전/오후 시:분」이다", async () => {
    window.location.hash = "#history";
    historyReply = () => json({ success: true, data: { rows: [JOB] } });
    const line = { companyName: "시험회사 가", representative: "시험대표", phone: "끝자리 0001", email: "o***@example.com", status: "sent", chatSignal: "", emailSignal: "", companyKey: "k-1", hasMail: true, eventCount: 2 };
    jobDetailReply = () =>
      json({ success: true, data: { recipients: [{ ...line, id: "r-1", emailSentAt: at(24, 12, 0) }, { ...line, id: "r-2", viewedAt: at(25, 0, 5) }] } });
    timelineReply = () => json({ success: true, data: { items: [], job: { senderName: "시험담당", createdAt: at(24, 14, 0) } } });
    await mount();
    await waitFor(() => cellsOf("보낸 일별 기록").length > 0, "보낸 줄");
    expect(cellsOf("보낸 일별 기록")[0]).toBe("12.24 오후 2:00");
    await clickOn('table[aria-label="보낸 일별 기록"] tbody tr');
    await waitFor(() => cellsOf("받은 분").length > 0, "받은 분");
    expect(cellsOf("받은 분")).toContain("12.24 오후 12:00");
    expect(cellsOf("받은 분")).toContain("12.25 오전 12:05");
    const head = Array.from(document.querySelectorAll("h3")).find((el) => el.textContent === "서류 안내");
    expect(head?.nextElementSibling?.textContent).toMatch(/^12\.24 오후 2:00 · 시험담당 · /);
    await press('table[aria-label="받은 분"] button', "기록 2건");
    await waitFor(() => find("dd", "시험담당 · 12.24 오후 2:00") !== undefined, "흐름 창의 보낸 사람 줄");
  });

  it("BM20 업체별 목록과 받은 안내의 때도 같은 꼴이다", async () => {
    window.location.hash = "#history";
    const company = { key: "k-1", companyName: "시험회사 가", representative: "시험대표", phone: "끝자리 0001", email: "", count: 1, lastReceivedAt: at(18, 10, 30), lastSignal: "", sourceRowId: "" };
    historyReply = (url) => json({ success: true, data: { rows: url.includes("mode=companies") ? [company] : [] } });
    companyReply = () =>
      json({ success: true, data: { ...company, bizNo: "", items: [{ jobId: "job-9", createdAt: at(11, 16, 15), title: "결과 안내", channel: "chat", senderName: "시험담당", emailSignal: "", chatSignal: "", emailSource: "", emailError: "", status: "sent", error: "" }] } });
    await mount();
    await press('[role="radio"]', "업체별");
    await waitFor(() => cellsOf("업체별 기록").length > 0, "업체 줄");
    expect(cellsOf("업체별 기록")).toContain("12.18 오전 10:30");
    await press("table button", "1건");
    await waitFor(() => cellsOf("받은 안내").length > 0, "받은 안내");
    expect(cellsOf("받은 안내")[0]).toBe("12.11 오후 4:15");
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
