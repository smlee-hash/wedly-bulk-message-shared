// 1단계(받을 분 고르기) — 담당·검색 조회 파라미터와 선택 유지 계산.
//
// 2026-09-04 개편: 탭 3개(조건으로 찾기·목록에서 고르기·번호 붙여넣기)와 진행상태 칸이 없어졌다.
// 대상은 「정부지원금 계약일이 적힌 고객」 하나로 고정되고, 화면은 담당·검색만 보낸다.

export const MANAGER_ALL = "__all__";
export const MANAGER_MINE = "__mine__";
export const LIST_DEBOUNCE_MS = 300;
export const LOADING_TARGETS_HINT = "대상을 불러오는 중이에요";
export const SEARCH_PLACEHOLDER = "예) 위들리 · 김대표 · 4567";

/** 첫 조회는 즉시, 담당·검색 변경만 잠깐 기다린다. */
export function listFetchDelayMs(input: {
  hadListQuery: boolean;
  managerChanged?: boolean;
  searchChanged?: boolean;
}): number {
  if (!input.hadListQuery) return 0;
  if (input.managerChanged || input.searchChanged) return LIST_DEBOUNCE_MS;
  return 0;
}

/** 고른 사람 중 지금 목록에 안 보이는 수 — 화면이 「그중 N명은 안 보여요」로 알린다. */
export function hiddenPickedCount(pickedKeys: string[], visibleKeys: string[]): number {
  const shown = new Set(visibleKeys);
  return pickedKeys.filter((k) => !shown.has(k)).length;
}

/** 명단에서 빠진 한 사람 — 열쇠와 빠진 사유(수신거부·중복 번호 …). */
export interface PickedDrop {
  key: string;
  reason: string;
}

/** 두 줄이 「같은 값」인가 — 칸이 하나라도 다르면 새 줄로 갈아 끼운다(줄은 납작한 객체다). */
function sameRow(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  if (ka.length !== kb.length) return false;
  return ka.every((k) =>
    Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
  );
}

/**
 * 새 목록을 받을 때마다 고른 명단을 손본다.
 *
 * ★규칙 **세** 가지가 서로 다른 방향이라 헷갈리기 쉽다 —
 *  ㉠ **이번 목록에 있는데 보낼 수 없게 바뀌었으면 뺀다.** 수신거부한 분이 「보낼 사람」으로
 *     세어지면 담당자가 오해한다. 서버가 발송 직전 또 거른다는 것과 별개로 화면이 먼저 정직해야 한다.
 *  ㉡ **이번 목록에 아예 없으면 그대로 둔다.** 검색·담당을 바꿔 안 보이는 것일 뿐 자격이 사라진 게
 *     아니다. 여기서 빼면 「담아 두기」가 통째로 깨진다.
 *  ㉢ **이번 목록에 있고 여전히 보낼 수 있으면 새 줄로 갈아 끼운다.** 옛 줄을 그대로 두면
 *     표에는 새 대표자명이 보이는데 명단엔 옛 이름이 남아 발송 확인이 어긋난다.
 *
 * 바뀐 게 없으면 **받은 Map 을 그대로** 돌려준다 — 화면이 괜히 다시 그려지지 않게.
 */
export function reconcilePicked<T extends { sendable: boolean; excludeReason: string }>(
  picked: Map<string, T>,
  incoming: Array<{ key: string; row: T }>,
): { picked: Map<string, T>; dropped: PickedDrop[] } {
  const byKey = new Map<string, T>();
  for (const item of incoming) {
    if (!byKey.has(item.key)) byKey.set(item.key, item.row);
  }
  const dropped: PickedDrop[] = [];
  const next = new Map<string, T>();
  let changed = false;
  for (const [key, old] of picked) {
    const fresh = byKey.get(key);
    if (!fresh) {
      next.set(key, old); // ㉡ 목록에 없음 → 그대로
      continue;
    }
    if (!fresh.sendable) {
      dropped.push({ key, reason: fresh.excludeReason || "제외" }); // ㉠ 뺀다
      changed = true;
      continue;
    }
    if (sameRow(old, fresh)) {
      next.set(key, old);
    } else {
      next.set(key, fresh); // ㉢ 갈아 끼운다
      changed = true;
    }
  }
  return changed ? { picked: next, dropped } : { picked, dropped };
}

/**
 * 자동으로 빠진 사람 알림을 **쌓는다**.
 *
 * ★검색어를 천천히 치면 조회가 여러 번 돈다. 새 응답으로 알림을 통째로 갈아치우면 첫 응답이
 *  알린 「수신거부 1명 빠짐」이 곧바로 지워져 담당자는 인원이 왜 줄었는지 영영 못 본다.
 *  같은 사람이 두 번 빠질 일은 없으니 열쇠로 합친다. 비우는 것은 **사람이 닫거나 발송이 시작될 때**뿐.
 * ★단 **다시 보낼 수 있게 된 사람은 지운다**(`sendableKeys`). 중복 번호를 고쳐 되살아났는데도
 *  「명단에서 뺐어요 · 체크가 잠깁니다」가 남아 있으면 그 안내가 거짓말이 된다.
 *
 * 바뀐 게 없으면 받은 배열을 그대로 돌려준다 — 화면이 괜히 다시 그려지지 않게.
 */
export function mergeDropped(
  prev: PickedDrop[],
  next: PickedDrop[],
  sendableKeys: Iterable<string> = [],
): PickedDrop[] {
  const recovered = new Set(sendableKeys);
  const by = new Map<string, PickedDrop>();
  for (const d of prev) {
    if (recovered.has(d.key)) continue; // 되살아난 사람 → 알림에서 지운다
    by.set(d.key, d);
  }
  for (const d of next) by.set(d.key, d); // 자리는 그대로 두고 사유만 최신으로
  const out = [...by.values()];
  if (out.length === prev.length && out.every((d, i) => d === prev[i])) return prev;
  return out;
}

/**
 * 「수신거부 2 · 중복 번호 1」 — 사유별 건수를 적는 **문법의 정본**.
 *
 * ★1단계(고르다 빠진 사람)와 3단계(발송이 걸러낸 사람)가 같은 뜻을 말한다. 두 곳이 각자
 *  모양을 만들면 같은 뜻이 두 모양으로 그려진다 — 그래서 여기 한 곳에서만 정한다.
 *  3단계 도우미(step3-helpers)가 이 함수를 가져다 쓴다.
 */
export function reasonCountsText(pairs: Array<{ reason: string; count: number }>): string {
  return pairs.map((p) => `${p.reason} ${p.count}`).join(" · ");
}

/** 「수신거부 2 · 중복 번호 1」 — 왜 몇 명이 명단에서 빠졌는지. */
export function droppedSummary(dropped: PickedDrop[]): string {
  const by = new Map<string, number>();
  for (const d of dropped) by.set(d.reason, (by.get(d.reason) ?? 0) + 1);
  return reasonCountsText([...by.entries()].map(([reason, count]) => ({ reason, count })));
}

export function uniqueManagers(targets: Array<{ manager: string }>): string[] {
  const names = new Set<string>();
  for (const t of targets) {
    const n = t.manager.trim();
    if (n) names.add(n);
  }
  return [...names].sort((a, b) => a.localeCompare(b, "ko"));
}

export function mergeManagerNames(prev: string[], incoming: string[]): string[] {
  return uniqueManagers([...prev, ...incoming].map((manager) => ({ manager })));
}

/** 담당 드롭다운 → 서버 조회 파라미터. 기본 「내 고객」. */
export function managerQueryOf(selected: string): { onlyMine: boolean; managerName?: string } {
  if (selected === MANAGER_MINE) return { onlyMine: true };
  if (selected === MANAGER_ALL) return { onlyMine: false };
  const managerName = selected.trim();
  if (!managerName) return { onlyMine: true };
  return { onlyMine: false, managerName };
}

export type ManagerScope =
  | { mode: "mine" }
  | { mode: "all" }
  | { mode: "named"; managerName: string };

/**
 * 서버가 받는 담당 파라미터 해석.
 * onlyMine 을 안 보내면 내 고객 — 화면만 열어도 전체 고객이 내려가지 않게.
 * onlyMine:true 일 때 클라이언트가 보낸 이름은 쓰지 않는다.
 */
export function resolveManagerScope(body: {
  onlyMine?: boolean;
  managerName?: string;
}): ManagerScope {
  const named = typeof body.managerName === "string" ? body.managerName.trim() : "";
  if (body.onlyMine === true || (body.onlyMine !== false && !named)) {
    return { mode: "mine" };
  }
  if (named) return { mode: "named", managerName: named };
  return { mode: "all" };
}

/** 담당을 고를 수 없는 앱(파트너)에서 고르개 자리에 뜨는 글. */
export const MANAGER_LOCKED_LABEL = "내 고객만 볼 수 있어요";
/** 아직 잠금 여부를 모르는 동안 그 자리에 뜨는 글. */
export const MANAGER_UNKNOWN_LABEL = "확인 중…";

/** `null` = 아직 서버 답을 못 받아 **모름**. 모르는 동안엔 고르개를 그리지 않는다. */
export type ManagerLock = boolean | null;

/**
 * 담당 잠금 상태를 다음 값으로.
 *
 * ★조회가 **실패**하면 지금 상태를 그대로 지킨다 — 한 번 잠긴 사용자에게 갑자기 고르개가
 *  나타나면 「고를 수 있나 보다」로 읽는다. 첫 조회가 실패하면 `null`(모름)이 그대로 남아
 *  화면은 고르개 대신 「확인 중」을 그린다.
 * ★응답에 **`lockedToMe` 칸이 아예 없으면**(값을 안 주던 옛 서버) 역시 그대로 지킨다.
 *  `Boolean(data?.lockedToMe)` 로 읽으면 「칸이 없음」과 「false」를 구분하지 못해,
 *  새 화면이 옛 서버와 만나는 배포 중간에 파트너 사용자에게 「전체」 선택지가 뜬다.
 *  그래서 `"lockedToMe" in data` 로 **칸의 있고 없음**을 먼저 가른다.
 */
export function nextManagerLock(prev: ManagerLock, res: { ok: boolean; data?: unknown }): ManagerLock {
  if (!res.ok) return prev;
  const data = res.data;
  if (!data || typeof data !== "object" || !("lockedToMe" in data)) return prev;
  return Boolean((data as { lockedToMe: unknown }).lockedToMe);
}

/** 담당 자리에 무엇을 그릴지 — 모름이면 고르개를 아예 안 그린다(고를 수 없는 것을 내밀지 않게). */
export function managerControl(lock: ManagerLock): "loading" | "locked" | "picker" {
  if (lock === null) return "loading";
  return lock ? "locked" : "picker";
}

/** 받을 분 목록이 비어 있을 때 표시하는 안내 문구 — 담당이 잠긴 파트너 앱에서는 변경 불가 사유를 그대로 알린다. */
export function emptyTargetsMessage(input: {
  search: string;
  loadedOnce: boolean;
  lockedToMe: ManagerLock;
}): string {
  if (input.search.trim()) return "검색어와 맞는 고객이 없어요. 다른 말로 찾아 보세요.";
  if (!input.loadedOnce) return "잠시만요, 대상을 불러오고 있어요.";
  if (input.lockedToMe === true) {
    return "본인 또는 같은 소속으로 배정된 계약 고객이 없어 발송할 수 없어요. 관리자에게 담당 컨설턴트·소속 설정을 확인해 주세요.";
  }
  return "이 담당자의 계약 고객이 없어요. 담당을 바꿔 보세요.";
}

/**
 * 이 줄이 환불 고객인가 — **판정 근거는 환불일 하나뿐이다**(2026-09-04 사장님 확정).
 *
 * ★진행상태 글자에 「환불」이 있어도 환불일이 비면 환불로 보지 않는다. 실제로 그런 줄이 있다.
 *  표의 빨간 띠와 3단계 경고가 같은 함수를 봐야 둘이 어긋나지 않는다.
 */
export function isRefunded(row: { refundedAt?: string | null }): boolean {
  return Boolean(row.refundedAt && String(row.refundedAt).trim());
}

/** 한 칸에 늘어놓을 딱지 수 — 넘치면 「+N」으로 접는다(표 칸이 좁다). */
export const STATUS_BADGES_SHOWN = 2;

/**
 * 표의 진행상태 딱지 — **딱지마다 색과 글자가 같은 값을 본다.**
 *
 * ★두 번 데였다.
 *  ㉠ 색은 배열 전체에 「계약완료」가 있는지로 정하고 글자는 첫 값을 그려서
 *     `["진행중","계약완료"]` 가 **초록색 「진행중」** 으로 떴다 — 색이 거짓말.
 *  ㉡ 그걸 고치며 「계약완료」만 그렸더니, 진행상태가 「환불」인데 환불일은 빈칸인 줄(운영 DB 실측 1건)이
 *     **빨간 표시도 없고 딱지는 초록 「계약완료」** 라 담당자가 「환불」을 **어디서도 못 봤다.**
 *  그래서 **원래 들어 있던 상태를 다 보이게** 하되, 딱지 하나하나가 제 글자에 맞는 색을 쓴다.
 *  계약 고객이라는 게 요점이라 「계약완료」를 앞에 세우고 나머지는 원래 순서대로.
 */
export function statusBadgesOf(
  statuses: string[],
  maxShown: number = STATUS_BADGES_SHOWN,
): Array<{ label: string; variant: "green" | "default" }> {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const s of statuses) {
    const v = (s ?? "").trim();
    if (!v || seen.has(v)) continue;
    seen.add(v);
    list.push(v);
  }
  if (list.length === 0) return [];
  const ordered = [...list.filter((s) => s === "계약완료"), ...list.filter((s) => s !== "계약완료")];
  const shown = ordered.slice(0, Math.max(1, maxShown));
  const badges = shown.map((label) => ({
    label,
    // 초록은 오직 「계약완료」 — 딱지의 색과 글자가 어긋나는 짝이 없다.
    variant: label === "계약완료" ? ("green" as const) : ("default" as const),
  }));
  const rest = ordered.length - shown.length;
  if (rest > 0) badges.push({ label: `+${rest}`, variant: "default" });
  return badges;
}

export function managerSelectOptions(
  managerNames: string[],
): Array<{ value: string; label: string }> {
  return [
    { value: MANAGER_MINE, label: "내 고객" },
    { value: MANAGER_ALL, label: "전체" },
    ...uniqueManagers(managerNames.map((manager) => ({ manager }))).map((name) => ({
      value: name,
      label: name,
    })),
  ];
}

/** 조회 중이거나 실패면 다음 단계·발송을 막는다. */
export function canProceedWithTargets(input: {
  loading: boolean;
  selectedCount: number;
  loadError?: string;
}): boolean {
  if (input.loading) return false;
  if (input.loadError) return false;
  return input.selectedCount > 0;
}

export type Step1ListPhase = "loading" | "error" | "ready";

/** 조회 실패면 옛 목록·통계를 그리지 않는다. 조회 중이 오류보다 앞선다. */
export function step1ListPhase(input: { loading: boolean; loadError?: string }): Step1ListPhase {
  if (input.loading) return "loading";
  if (input.loadError) return "error";
  return "ready";
}

// ────────────────────────────────────────────── 채널(알림톡·채팅 / 이메일 / 둘 다)
//
// 2026-09-05 이메일 채널 추가. 화면의 정본은 승인 시안
// docs/superpowers/specs/2026-09-04-email-send-preview.html §1단계.

export type BulkChannel = "chat" | "email" | "both";

/** 구간 단추 3개 — 값·글자·순서의 정본. */
export const CHANNEL_OPTIONS: Array<{ value: BulkChannel; label: string }> = [
  { value: "chat", label: "알림톡·채팅" },
  { value: "email", label: "이메일" },
  { value: "both", label: "둘 다" },
];

const CHANNEL_NOTES: Record<BulkChannel, string> = {
  chat: "지금과 같습니다 — 채널톡 상담방에 본문을 심고 알림톡으로 도착을 알립니다(문자는 막아 둔 채널).",
  email:
    "이메일은 주소가 있는 분에게만 나갑니다. 주소가 없는 분은 표에 「이메일 없음」으로 그대로 보이고, 칸에서 직접 입력할 수 있어요.",
  both: "알림톡·채팅은 번호가 있는 분에게, 이메일은 주소가 있는 분에게 각각 나갑니다. 둘 다 있는 분은 두 통로로 받습니다.",
};

/** 구간 단추 밑에 붙는 한 줄 설명 — 고른 통로가 무엇을 하는지. */
export function channelNote(channel: BulkChannel): string {
  return CHANNEL_NOTES[channel];
}

/** 이메일 열·이메일 카드·경고 상자를 그리는 채널인가. */
export function emailMode(channel: BulkChannel): boolean {
  return channel !== "chat";
}

/**
 * 채널 판정에 필요한 줄의 칸들.
 * 번호 쪽(`sendable`·`excludeReason`)과 이메일 쪽(`emailSendable`·`emailExcludeReason`)은
 * **서로 독립**이다 — 번호가 없어도 주소가 있으면 이메일로는 보낼 수 있다(서버 판정과 같은 규칙).
 */
export interface ChannelTarget {
  sendable: boolean;
  excludeReason: string;
  email: string;
  emailSource: string;
  emailSendable: boolean;
  emailExcludeReason: string;
}

/** 이 채널로 이 줄에 보낼 수 있나 — 「둘 다」는 하나만 되어도 보낸다(각 통로로 각각 나간다). */
export function sendableForChannel<T extends ChannelTarget>(t: T, channel: BulkChannel): boolean {
  if (channel === "chat") return Boolean(t.sendable);
  if (channel === "email") return Boolean(t.emailSendable);
  return Boolean(t.sendable) || Boolean(t.emailSendable);
}

/**
 * 표의 발송 칩에 적을 사유.
 *
 * ★「둘 다」에서 막힌 줄은 **두 사유를 다 적는다.** 한쪽만 적으면(예: 「이메일 없음」)
 *  번호도 없다는 사실이 화면에서 사라져, 담당자는 번호만 채우면 갈 줄로 읽는다.
 */
export function channelExcludeReason<T extends ChannelTarget>(t: T, channel: BulkChannel): string {
  if (sendableForChannel(t, channel)) return "";
  if (channel === "chat") return t.excludeReason || "제외";
  if (channel === "email") return t.emailExcludeReason || "이메일 없음";
  const reasons = [t.excludeReason || "제외", t.emailExcludeReason || "이메일 없음"];
  return reasons[0] === reasons[1] ? reasons[0] : reasons.join(" · ");
}

/**
 * 아직 값이 없을 뿐인 사유 — 채우면 보낼 수 있다(금색). 나머지는 막힌 것이라 빨강.
 * ★「반송됨」은 여기 **안 넣는다** — 주소가 없는 게 아니라 넣었던 주소가 되돌아온 것이라
 *  같은 주소를 다시 넣으면 또 막힌다(금색으로 두면 「채우면 된다」로 읽힌다).
 */
const SOFT_EXCLUDE_REASONS = new Set(["번호 없음", "이메일 없음"]);

/** 발송 칩 색 — 사유 글자 하나만 보고 정한다(색과 글자가 어긋나지 않게). */
export function excludeChipVariant(reason: string): "yellow" | "red" {
  const parts = reason.split("·").map((s) => s.trim()).filter(Boolean);
  return parts.length > 0 && parts.every((p) => SOFT_EXCLUDE_REASONS.has(p)) ? "yellow" : "red";
}

/**
 * 채널 기준의 「보낼 수 있나」·사유로 갈아 끼운 줄.
 *
 * ★표·전체 고르기·명단 손질(reconcilePicked)이 전부 `sendable` 한 칸만 본다 —
 *  채널을 여기서 한 번 녹여 두면 그 아래는 채널을 몰라도 된다.
 * 바뀔 게 없으면 **받은 줄을 그대로** 돌려준다(화면이 괜히 다시 그려지지 않게).
 */
export function targetForChannel<T extends ChannelTarget>(t: T, channel: BulkChannel): T {
  const sendable = sendableForChannel(t, channel);
  const excludeReason = channelExcludeReason(t, channel);
  if (sendable === t.sendable && excludeReason === t.excludeReason) return t;
  return { ...t, sendable, excludeReason };
}

/**
 * 보내는 곳 때문에 빠진 분을 기억해 두었다가, 보낼 수 있는 길로 되돌리면 다시 담는다.
 *
 * ★기억하는 것은 **앞 길로는 보낼 수 있던 분**뿐이다. 수신거부처럼 길과 상관없이 막힌 분은 기억하지 않는다.
 * ★다시 담는 것은 보내는 곳이 **바뀐 때에만**이다(`changed`). 목록을 다시 읽는 것만으로 명단이 늘면 안 된다.
 * ★`rows` 는 길을 녹이기 전 줄이다 — 한 길로 녹인 줄을 기억하면 다른 길에서 보낼 수 있는지 알 수 없다.
 * 지금 목록에 없는 분은 기억해 둔 줄로 판단한다(찾기로 가려졌을 뿐이다).
 */
export function repickForChannel<T extends ChannelTarget>(
  picked: Map<string, T>,
  parked: Map<string, T>,
  rows: Array<{ key: string; row: T }>,
  dropped: PickedDrop[],
  at: { channel: BulkChannel; previous: BulkChannel | null; changed: boolean },
): { picked: Map<string, T>; parked: Map<string, T> } {
  // 같은 열쇠가 두 줄이면 먼저 나온 줄을 쓴다(reconcilePicked 와 같다)
  const byKey = new Map([...rows].reverse().map((item) => [item.key, item.row] as const));
  const waiting = new Map(parked);
  for (const { key } of dropped) {
    const row = byKey.get(key);
    if (row && at.previous && sendableForChannel(row, at.previous)) waiting.set(key, row);
  }
  const nextPicked = new Map(picked);
  const nextParked = new Map<string, T>();
  for (const [key, old] of waiting) {
    if (picked.has(key)) continue;
    const merged = byKey.get(key) ?? old;
    const row = targetForChannel(merged, at.channel);
    if (at.changed && row.sendable) nextPicked.set(key, row);
    else nextParked.set(key, merged);
  }
  return { picked: nextPicked.size === picked.size ? picked : nextPicked, parked: nextParked };
}

/* ────────────────────── 반송 표식(2026-09-07 2단계) ────────────────────── */

/** 서버 `emailExcludeReason` 열거에 늘어난 값(2026-09-07) — 표식 판정의 정본 글자. */
export const BOUNCED_REASON = "반송됨";
/** 1단계 이메일 열의 반송 칩 글자 — 시안 그대로. */
export const BOUNCED_CHIP_LABEL = "반송됨 · 주소 확인";

/**
 * 반송 표식이 실려 오는 칸들.
 * ★사유는 **기존 `emailExcludeReason` 열거에 「반송됨」이 늘어난 것**이다(2026-09-07 서버 확정본) —
 *  새 칸을 만들지 않았다. 주소·날짜 두 칸만 선택 칸이다(옛 응답에는 없다).
 */
export interface BouncedMark {
  emailExcludeReason?: string;
  /** 되돌아온 주소(가려서 온다). */
  bouncedEmail?: string;
  /** 되돌아온 날. */
  bouncedAt?: string;
}

/**
 * 이 줄의 주소가 되돌아왔나.
 *
 * ★「이메일 없음」과 뜻이 다르다 — 없는 것은 채우면 되지만, 반송은 **넣었던 주소가 틀렸다**는
 *  사실이다. 한 모양으로 두면 담당자는 같은 주소를 다시 넣는다.
 */
export function isBouncedTarget(t: BouncedMark): boolean {
  return String(t.emailExcludeReason ?? "").trim() === BOUNCED_REASON;
}

/**
 * 반송 칩 옆에 적을 한 마디 — 「ds***@naver.com (9/6)」.
 * ★주소가 없으면 빈 글자(지어내지 않는다), 날짜가 모양이 아니면 주소만 적는다.
 */
export function bouncedNote(t: { bouncedEmail?: string; bouncedAt?: string }): string {
  const addr = String(t.bouncedEmail ?? "").trim();
  if (!addr) return "";
  const raw = String(t.bouncedAt ?? "").trim();
  if (!raw) return addr;
  const d = new Date(raw);
  if (!Number.isFinite(d.getTime())) return addr;
  return `${addr} (${d.getMonth() + 1}/${d.getDate()})`;
}

/** 손으로 넣은 이메일 — `persist` 는 「고객 자료에도 저장」 스위치. */
export interface ManualEmail {
  email: string;
  persist: boolean;
}

/** 직접 입력한 주소를 줄에 얹는다 — 그 줄은 그때부터 보낼 수 있는 줄이다(출처는 「manual」). */
export function applyManualEmail<T extends ChannelTarget>(t: T, manual?: ManualEmail): T {
  if (!manual || !manual.email) return t;
  return { ...t, email: manual.email, emailSource: "manual", emailSendable: true, emailExcludeReason: "" };
}

export interface EmailTargetCounts {
  /** 받을 사람 = 계약한 고객(검색 중이면 검색에 걸린 고객) */
  contract: number;
  /** 알림톡 가능 — 번호 기준 */
  chatOk: number;
  /** 이메일 가능 — 주소 기준 */
  emailOk: number;
  /** 자동 제외 — **고른 채널로** 못 보내는 줄 수 */
  excluded: number;
}

/**
 * 숫자 카드 4장의 값.
 *
 * ★앞 세 숫자는 채널과 상관없이 같다(사실이라서). **자동 제외만 채널 기준**이다 —
 *  이메일로 보내는데 「번호 없음」을 제외로 세면 담당자가 보낼 수 있는 사람을 놓친다.
 */
export function emailTargetCounts<T extends ChannelTarget>(
  targets: T[],
  channel: BulkChannel,
): EmailTargetCounts {
  let chatOk = 0;
  let emailOk = 0;
  let excluded = 0;
  for (const t of targets) {
    if (t.sendable) chatOk += 1;
    if (t.emailSendable) emailOk += 1;
    if (!sendableForChannel(t, channel)) excluded += 1;
  }
  return { contract: targets.length, chatOk, emailOk, excluded };
}

/* ────────────────────── 자료 구분(2026-10-07) ────────────────────── */

/**
 * 줄이 어느 자료에서 왔나 — 서버가 줄마다 실어 준다.
 * ★선택 칸이다: 옛 서버·붙여넣은 줄에는 없고, 없으면 정부지원금으로 읽는다(정책자금이 뒤에 생겼다).
 */
export type TargetSource = "government-subsidy" | "policy-fund";

/** 「구분」 칸 딱지 — 글자와 색이 한 곳에서 나온다. 값이 없으면 null(칸에 「—」). */
export function sourceBadgeOf(source?: TargetSource): { label: string; variant: "blue" | "purple" } | null {
  if (source === "government-subsidy") return { label: "정부지원금", variant: "blue" };
  if (source === "policy-fund") return { label: "정책자금", variant: "purple" };
  return null;
}

export interface SourceCounts {
  governmentSubsidy: number;
  policyFund: number;
}

/** 자료별 줄 수 — 정책자금이 아닌 줄(값 없음 포함)은 전부 정부지원금으로 센다. 둘을 더하면 줄 수와 같다. */
export function sourceCounts(targets: Array<{ source?: TargetSource }>): SourceCounts {
  let policyFund = 0;
  for (const t of targets) {
    if (t.source === "policy-fund") policyFund += 1;
  }
  return { governmentSubsidy: targets.length - policyFund, policyFund };
}

/**
 * 「받을 사람」 카드 제목(2026-10-08 승인 시안 이름 — 옛 「계약한 고객」) — 정책자금 줄이 있을 때만 자료별 수를 붙인다.
 * ★0건이면 받은 제목 그대로다(옛 서버·정부지원금만인 담당에게는 화면이 달라지지 않는다).
 */
export function contractCardLabel(base: string, counts: SourceCounts): string {
  if (counts.policyFund < 1) return base;
  return `${base} · 정부지원금 ${counts.governmentSubsidy.toLocaleString("ko-KR")} · 정책자금 ${counts.policyFund.toLocaleString("ko-KR")}`;
}

export const MANUAL_EMAIL_FORMAT_ERROR = "이메일 형식이 아니에요 (예: ceo@company.co.kr)";
export const MANUAL_EMAIL_DUPLICATE_ERROR = "이 발송의 다른 회사와 같은 주소예요 — 중복으로 제외돼요";
export const MANUAL_EMAIL_OPTOUT_ERROR = "수신거부한 주소예요 — 보낼 수 없어요";

/** 서버(targets.ts normalizeEmail)와 같은 형식 검사. */
const MANUAL_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 비교·저장은 늘 소문자·공백 없는 꼴로 — 대문자로 친 주소가 중복 검사를 빠져나가지 않게. */
export function normalizeManualEmail(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * 손으로 친 주소 즉시 검사 — 통과하면 빈 글자.
 *
 * ★오타 한 글자면 **다른 사람에게 계약 안내가 간다.** 그래서 세 가지를 화면에서 먼저 막는다:
 *  ① 형식 ② 수신거부(서버가 「수신거부」로 내려준 줄의 주소) ③ 이 발송 안 다른 회사와 같은 주소.
 * ★수신거부 명단을 화면이 따로 들고 있지 않다 — 목록 응답의 `emailExcludeReason` 이 유일한 근거다.
 *  (서버가 발송 직전에 한 번 더 거른다. 화면 검사는 담당자에게 **왜 안 되는지**를 알리는 몫.)
 */
export function validateManualEmail(
  value: string,
  targets: Array<{ rowId: string; email: string; emailExcludeReason: string }>,
  rowId: string,
): string {
  const v = normalizeManualEmail(value);
  if (!MANUAL_EMAIL_RE.test(v)) return MANUAL_EMAIL_FORMAT_ERROR;
  for (const t of targets) {
    if (t.emailExcludeReason === "수신거부" && normalizeManualEmail(t.email) === v) {
      return MANUAL_EMAIL_OPTOUT_ERROR;
    }
  }
  for (const t of targets) {
    if (t.rowId === rowId) continue;
    if (normalizeManualEmail(t.email) === v) return MANUAL_EMAIL_DUPLICATE_ERROR;
  }
  return "";
}

/**
 * 아래 단추 옆 「지금 고른 사람 N명 · 이메일 M명」.
 *
 * ★`total` 은 담은 그대로 센다 — 검색·담당을 바꿔 화면에서 사라진 사람도 명단에는 남아 있고
 *  (그 수는 옆에 따로 알린다), 채널 기준으로 못 보내게 된 사람은 이미 명단에서 빠진 뒤다.
 */
export function pickedCounts<T extends { emailSendable: boolean }>(
  picked: Iterable<T>,
  channel: BulkChannel,
): { total: number; email: number } {
  let total = 0;
  let email = 0;
  const counts = emailMode(channel);
  for (const t of picked) {
    total += 1;
    if (counts && t.emailSendable) email += 1;
  }
  return { total, email };
}
