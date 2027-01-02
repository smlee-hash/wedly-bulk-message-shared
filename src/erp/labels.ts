// ERP 새 화면이 쓰는 글과 작은 순수 함수. 자료·발송 판단은 여기서 새로 만들지 않는다.

import { detectAdWords } from "../rules";
import { channelBadges, formatHistoryTime, jobMetaLine, type HistoryChannel } from "../screen/history-helpers";
import { applyFillsToBody, bodyToText } from "../screen/step2-helpers";
import { emailMode } from "../screen/step1-helpers";
import { SUBJECT_CHECK_LABEL } from "../screen/step3-helpers";
import type { useBulkState } from "../screen/useBulkState";

export type Bulk = ReturnType<typeof useBulkState>;

/** 2단계에서 단계를 옮겨도 남아야 하는 화면 쪽 기억. */
export interface ComposeMemory {
  /** 안내문을 손으로 고쳤거나 채운 뒤 — 다시 만들면 사라지므로 먼저 묻는다. */
  touched: boolean;
  setTouched: (on: boolean) => void;
  /** 빈칸에 적던 값(채우기를 누르기 전). */
  fills: Record<string, string>;
  setFill: (key: string, value: string) => void;
  clearFills: () => void;
  /** 「받는 사람으로 보기」에서 고른 사람 — 3단계 미리보기도 같은 사람을 본다. */
  who: string;
  setWho: (key: string) => void;
}

export const num = (value: number) => value.toLocaleString("ko-KR");
export const chatUsed = (s: Bulk) => s.channel !== "email";
export const mailUsed = (s: Bulk) => emailMode(s.channel);

/** 이메일의 제목·미리보기 문구·본문 — [확인 필요]에 채운 값까지 넣은, 고객이 받는 그대로의 글. */
export function shownMail(s: Bulk): { subject: string; preheader: string; text: string } {
  if (!s.emailBody) return { subject: s.emailSubject, preheader: s.emailPreheader, text: "" };
  const body = applyFillsToBody({ ...s.emailBody, subject: s.emailSubject, preheader: s.emailPreheader }, s.emailFilled);
  return { subject: body.subject, preheader: body.preheader, text: bodyToText(body) };
}

/**
 * 원문과 지금 고른 길의 안내문(이메일이면 제목·미리보기 문구까지)에서 광고로 읽힐 낱말.
 * 서버가 알려 준 낱말(`s.adWords`)은 합치지 않는다 — 채팅 안내문에서만 뽑은 것이라,
 * 이메일로 바꾼 뒤에도 옛 낱말이 남아 발송 확인으로 못 간다.
 */
export function adWordsOf(s: Bulk): string[] {
  const parts = [s.originalText];
  if (chatUsed(s)) parts.push(s.composedText);
  if (mailUsed(s) && s.emailBody) {
    const mail = shownMail(s);
    parts.push(mail.subject, mail.preheader, mail.text);
  }
  return detectAdWords(parts.join("\n"));
}

/**
 * 신호 말 — 새 화면에서 「확인」은 알림톡·채팅을 본 것, 「열어 봄」은 이메일이다.
 * 서버와 공용 함수는 거꾸로 부르고 옛 화면이 그대로 쓰므로, 보여 줄 때만 바꾼다.
 */
const SIGNAL_RENAME: Record<string, string> = { 확인함: "열어 봄", "열어 봄": "확인" };
export const signalText = (label: string) => SIGNAL_RENAME[label] ?? label;

export const MAIL_OPENED_NOTE = "이메일의 「열어 봄」은 메일 안의 첨부·단추·「브라우저에서 보기」를 누른 분만 셉니다.";

/** 아직 안 채운 [확인 필요] 표식 — 채팅·이메일 따로. */
export function blanksOf(s: Bulk): { chat: string[]; mail: string[] } {
  return {
    chat: chatUsed(s) ? s.remainingMarkers : [],
    mail: mailUsed(s) ? s.emailFillMarkers.filter((marker) => !(s.emailFilled[marker] ?? "").trim()) : [],
  };
}

export const MAIL_TEST_NOTE = "시험 발송에는 개인화 값이 들어가지 않습니다. 이름이 바뀐 모습은 「받는 사람으로 보기」로 확인해 주십시오.";

export type TabId = "send" | "history" | "manual";

export const TABS: readonly { id: TabId; label: string }[] = [
  { id: "send", label: "보내기" },
  { id: "history", label: "보낸 기록" },
  { id: "manual", label: "사용 방법" },
];

export const STEP_NAMES = ["받을 분 고르기", "안내문 만들기", "발송 확인"] as const;

/** 원문 글자 한도 — 서버 변환 통로가 받는 길이(지금 화면의 4000 과 같은 값). */
export const ORIGINAL_MAX_LEN = 4000;

export const SAMPLE_ORIGINAL = "필요한 서류를 보내 주셔야 합니다. 사업자등록증과 재무제표입니다.";

/** 서버가 준 못 보내는 까닭 가운데 하나를 고른다(수신 거부 > 번호 > 반송 > 이메일). */
const REASON_ORDER = ["수신거부", "번호 없음", "중복 번호", "중복 주소", "반송됨", "이메일 없음", "범위 밖", "제외"];
const REASON_RENAME: Record<string, string> = { 수신거부: "수신 거부", 반송됨: "메일 반송됨" };

export function whyNot(reason: string): string {
  const parts = reason.split(" · ").map((part) => part.trim()).filter(Boolean);
  const first = REASON_ORDER.find((name) => parts.includes(name)) ?? parts[0] ?? "제외";
  return REASON_RENAME[first] ?? first;
}

/** 「기한을」「요일을」 — 끝 글자 받침에 맞춘다. 한글이 아니면 「을(를)」. */
export function withObjectParticle(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (Number.isNaN(code) || code < 0 || code > 11171) return `${word}을(를)`;
  return `${word}${code % 28 === 0 ? "를" : "을"}`;
}

/** 서버가 시험 발송 하루 한도를 넘겼다고 알리면 그 숫자를 시안 글로 바꿔 보인다. */
export function testLimitMessage(error: string): string {
  const found = /시험 발송은 하루 (\d+)건까지/.exec(error);
  return found ? `시험 발송은 하루 ${found[1]}번까지입니다.` : error;
}

/** 모르는 값은 화면에서 「-」 한 가지로 보인다(기록 쪽 함수는 긴 줄표를 준다). */
export const dash = (text: string) => (text === "\u2014" || !text ? "-" : text);

/** 줄마다 새로 만들면 받는 분이 많을 때 글자를 칠 때마다 늦어진다. 하나를 함께 쓴다. */
const KOREA_YEAR = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", year: "numeric" });

/** 「12.28」. 올해(한국 날짜)가 아니면 지난해 일이 올해 것처럼 보이지 않게 「2025.12.28」. */
function dayText(year: string, month: string, day: string, now: Date): string {
  const thisYear = KOREA_YEAR.format(now);
  return `${year === thisYear ? "" : `${year}.`}${Number(month)}.${Number(day)}`;
}

/** 보낸 기록의 때 — 「12.24 오후 2:00」. 시각을 읽는 방식(이 컴퓨터 시각)은 공용 함수 그대로이고 모양만 바꾼다. */
export function when(iso: string | null | undefined, now = new Date()): string {
  const full = formatHistoryTime(iso);
  const found = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(full);
  if (!found) return dash(full);
  const [, year, month, day, hour, minute] = found;
  const h = Number(hour);
  return `${dayText(year, month, day, now)} ${h < 12 ? "오전" : "오후"} ${h % 12 || 12}:${minute}`;
}

/** 발송 한 건의 윗줄 — 공용 글에서 때만 같은 꼴로 바꾼다. */
export const jobMeta = (job: Parameters<typeof jobMetaLine>[0]) =>
  jobMetaLine(job).replace(formatHistoryTime(job.createdAt), when(job.createdAt));

/** 계약·환불 날짜를 「12.28」로. 고객 자료에 손으로 적은 글이 올 수 있어, 날짜로 못 읽으면 그대로 보인다. */
export function shortDate(value: string, now = new Date()): string {
  const found = /^\s*(\d{4})([-./])(\d{1,2})\2(\d{1,2})\s*$/.exec(value);
  if (!found) return value;
  const [, year, , month, day] = found;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const real = date.getUTCMonth() === Number(month) - 1 && date.getUTCDate() === Number(day);
  return real ? dayText(year, month, day, now) : value;
}

/** 이메일 점검 줄의 새 화면 말. 통과·안 됨 판정은 공용 함수 그대로이고, 옛 화면의 글은 바꾸지 않는다. */
const CHECK_TEXT: Record<string, string> = {
  [SUBJECT_CHECK_LABEL]: "제목이 있습니다",
  "미리보기 문구 있음": "미리보기 문구가 있습니다",
  "[확인 필요] 0개": "[확인 필요] 빈칸이 없습니다",
  "사실 잠금 통과 — 원문의 값이 정리본에 그대로": "사실 내용을 바꾸지 않았습니다",
  "광고 표현 없음 — 정보성 안내만 보냅니다": "광고 표현이 없습니다",
  "깨진 링크 0 (변수 든 링크는 「검사 불가」로 표시)": "깨진 링크가 없습니다",
  "수신 설정 링크·수신거부 머리글 자동 포함": "수신 설정 링크와 수신 거부 표시가 들어갑니다",
  "발신 도메인 wedly.kr 인증(DKIM·DMARC) 정상": "보내는 주소를 확인했습니다",
};

export function checkText(label: string, attached: boolean): string {
  if (label === "첨부는 보관함 링크로 정상") return attached ? "첨부파일을 확인했습니다" : "첨부파일이 없습니다";
  return CHECK_TEXT[label] ?? label;
}

/** 시안 「채널」 칸 글. */
export function channelText(channel: HistoryChannel): string {
  if (channel === "both") return "둘 다";
  return channelBadges(channel)[0]?.label ?? "-";
}
