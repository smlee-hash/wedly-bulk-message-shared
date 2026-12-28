import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** 디자인 키트 내부 폴더를 직접 가져오는 주소. 새 부품은 `@wedly/ui-shared/design/<역할>` 로 가져온다. */
const kitImports = (code: string): string[] =>
  [...code.matchAll(/(?:from|import|require)\s*\(?\s*["'](@wedly\/ui-shared\/(?:src\/)?(?:boardui|sources)(?:\/[^"']*)?)["']/g)].map((m) => m[1]);

const files = readdirSync(__dirname, { recursive: true, encoding: "utf8" })
  .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name));

describe("디자인 고정 입구", () => {
  it("키트 내부 폴더를 직접 가져오는 파일이 없다", () => {
    expect(files.length).toBeGreaterThan(20);
    expect(files.filter((name) => kitImports(readFileSync(path.join(__dirname, name), "utf8")).length > 0)).toEqual([]);
  });

  it("검사 자체가 잡는다", () => {
    expect(kitImports('import { Button } from "@wedly/ui-shared/boardui/button";')).toHaveLength(1);
    expect(kitImports("const load = () => import('@wedly/ui-shared/src/sources/kit/button');")).toHaveLength(1);
    expect(kitImports('import { DataTable } from "@wedly/ui-shared/design/data-table";\nimport { Toast } from "@wedly/ui-shared/ui";')).toEqual([]);
  });
});
