"use client";

// 사용 방법 — 보낼 때 지키는 일곱 줄. 숫자는 서버와 같은 상수를 그대로 읽는다.

import { MAX_RECIPIENTS, TEST_SEND_CAP_PARTNER, TEST_SEND_CAP_STAFF } from "../screen/limits";
import { ORIGINAL_MAX_LEN, num } from "./labels";
import { Panel, Sheet } from "./parts";

export function Manual({ lockedToMe }: { lockedToMe: boolean | null }) {
  const testCap = lockedToMe === true ? TEST_SEND_CAP_PARTNER : TEST_SEND_CAP_STAFF;
  const rules = [
    { name: "정보를 알리는 안내만 보냅니다", note: "광고 낱말이 있으면 알려 드리고, 이메일은 보내지 못하게 막습니다." },
    { name: `한 번에 ${num(MAX_RECIPIENTS)}명까지 보냅니다`, note: "더 많으면 나눠서 보냅니다." },
    { name: `글은 ${num(ORIGINAL_MAX_LEN)}자까지 씁니다`, note: "[확인 필요] 빈칸을 모두 채워야 넘어갑니다." },
    { name: `시험 발송은 하루 ${num(testCap)}번입니다`, note: "내 번호로 먼저 받아 볼 수 있습니다." },
    { name: "보낸 뒤에는 취소할 수 없습니다", note: "보내기 전에 인원과 비용을 확인합니다." },
    { name: "수신 거부한 분은 자동으로 빠집니다", note: "이메일 끝에는 수신 설정 주소가 늘 들어갑니다." },
    { name: "알림톡이 실패해도 문자로 대신 보내지 않습니다", note: "보낸 기록에서 확인하고 따로 연락합니다." },
  ];
  return (
    <div className="mx-auto w-full max-w-3xl">
      <Panel title="보낼 때 지키는 것" flat>
        <Sheet className="py-0.5">
          <ul className="divide-y divide-separator-border">
            {rules.map((rule) => (
              <li key={rule.name} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                <div className="min-w-0">
                  <span className="block break-keep text-body-semibold text-text-primary">{rule.name}</span>
                  <span className="mt-0.5 block break-keep text-body-2-regular text-text-secondary">{rule.note}</span>
                </div>
              </li>
            ))}
          </ul>
        </Sheet>
      </Panel>
    </div>
  );
}
