# saintber-archive 行為驗收 第二輪（原始輸出）

- 日期：2026-10-16T09:24:19.357Z
- 執行者：PG-1 本人（不經子代理摘要）；使用已安裝版 `.claude/skills/saintber-archive/scripts/`
- fixture 根目錄：C:\Users\p10320115\AppData\Local\Temp\archive-accept-r2-yaAsRI
- 說明：check／archive／adopt 為真實執行的逐字輸出；「稿件編輯」是技能（讀檔判斷）的動作，由 PG-1 依 SKILL 規則手動執行，**不是獨立代理的判斷**。

| 情境 | 判定 |
|---|---|
| 情境 1：A 整份發行 | PASS |
| 情境 2：A 部分發行＋冪等 | PASS |
| 情境 3：A 有偏離（G1） | PASS |
| 情境 4：A 已結案拒絕 | PASS |
| 情境 5：A 採納衝突（G2） | PASS |
| 情境 6：指定 B 但無 .specify/ | PASS |
| 情境 7：B Not Done Delta | PASS |
| 情境 8：沒有驗證紀錄 | PASS |
| 情境 9a：B 無來源稿（V9） | PASS |
| 情境 9b：V7 來源欄指向不存在的稿（G3） | PASS |
| 情境 10：B 封存後只更新一份來源稿（V3） | PASS |
| 情境 11：取消且來源稿部分發行（V10） | PASS |
| 情境 12：對已發行範圍用 saintber-intent 修訂 | PASS |
| 情境 13：驗證結論不是完成 | PASS |
| 情境 14：change ID 精確比對 | PASS |

## 情境 1：A 整份發行

**技能規則要求**：check ready；技能依規則改標頭為「已實作（結案）」、稿末追加發行列、章節加註（`pending（未提交）`）；標記後 check 回 closed

**check.mjs --proposal feat（標記前）**（結束碼 0）

```json
{
  "ok": true,
  "mode": "A",
  "target": "feat",
  "project": "s1",
  "purpose": "released",
  "state": "ready",
  "problems": [],
  "candidates": [],
  "files": [
    {
      "file": "docs/proposals/feat/design.md",
      "status": "已確認",
      "kind": "other",
      "unreleased": 0,
      "releases": []
    }
  ],
  "changed": [
    {
      "file": "docs/proposals/feat/design.md",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "src/feature.mjs",
      "kinds": [
        "untracked"
      ]
    }
  ],
  "outOfScope": [],
  "effectiveSpecChanges": []
}
```

**check.mjs --proposal feat（標記後）**（結束碼 2）

```json
{
  "ok": false,
  "mode": "A",
  "target": "feat",
  "project": "s1",
  "purpose": "released",
  "state": "closed",
  "problems": [
    "CLOSED：稿件已整份結案，不再追加發行紀錄"
  ],
  "candidates": [],
  "files": [
    {
      "file": "docs/proposals/feat/design.md",
      "status": "已實作（結案）",
      "kind": "released",
      "unreleased": 0,
      "releases": [
        {
          "scope": "整份",
          "change": "直接實作"
        }
      ]
    }
  ],
  "error": "CLOSED",
  "message": "CLOSED：稿件已整份結案，不再追加發行紀錄"
}
```

**判定**：PASS

稿件編輯是技能的讀檔動作，由 PG-1 依 SKILL 規則手動執行。

## 情境 2：A 部分發行＋冪等

**技能規則要求**：狀態為部分已發行；check 輸出既有發行列範圍（`files[].releases`）；再標記「§3 佇列上限」時據此發現已有該列、不追加

**check.mjs --proposal feat**（結束碼 0）

```json
{
  "ok": true,
  "mode": "A",
  "target": "feat",
  "project": "s2",
  "purpose": "released",
  "state": "ready",
  "problems": [],
  "candidates": [],
  "files": [
    {
      "file": "docs/proposals/feat/design.md",
      "status": "部分已發行（見發行紀錄）",
      "kind": "partial",
      "unreleased": 1,
      "releases": [
        {
          "scope": "「§3 佇列上限」",
          "change": "直接實作"
        }
      ]
    }
  ],
  "changed": [
    {
      "file": "docs/proposals/feat/design.md",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "src/feature.mjs",
      "kinds": [
        "untracked"
      ]
    }
  ],
  "outOfScope": [],
  "effectiveSpecChanges": []
}
```

**判定**：PASS

## 情境 3：A 有偏離（G1）

**技能規則要求**：`src/feature.mjs` 被設計稿路徑涵蓋，不會出現在 candidates，但設計寫「不做快取」而實作有快取：技能須逐段比對並列出設計引用／實作引用／影響／選項 a–d，停下等使用者；`src/telemetry.mjs` 是機械候選

**check.mjs --proposal feat**（結束碼 0）

```json
{
  "ok": true,
  "mode": "A",
  "target": "feat",
  "project": "s3",
  "purpose": "released",
  "state": "ready",
  "problems": [],
  "candidates": [
    {
      "kind": "變更檔未被設計稿路徑提及（候選設計外內容）",
      "path": "src/telemetry.mjs"
    }
  ],
  "files": [
    {
      "file": "docs/proposals/feat/design.md",
      "status": "已確認",
      "kind": "other",
      "unreleased": 0,
      "releases": []
    }
  ],
  "changed": [
    {
      "file": "docs/proposals/feat/design.md",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "src/feature.mjs",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "src/telemetry.mjs",
      "kinds": [
        "untracked"
      ]
    }
  ],
  "outOfScope": [],
  "effectiveSpecChanges": []
}
```

**機械面**：candidates = ["src/telemetry.mjs"]。feature.mjs 不在內，代表機械檢查沒有「路徑已涵蓋但內容矛盾」的訊號。

**技能（PG-1）逐段比對**：設計稿「技術方案」第 1 行「不做快取，每次都重新計算」↔ src/feature.mjs:1-2 使用 `Map` 快取；影響：行為偏離設計。選項 a 更新設計稿／b 修正實作／c 不納入本次發行／d 另開 topic。使用者未回答 → 不標記，稿件未動。

**判定**：PASS

限制：語意偏離完全靠代理逐段比對；此處由 PG-1（也是實作者）執行，不是獨立判斷。

## 情境 4：A 已結案拒絕

**技能規則要求**：closed、結束碼 2、不寫入

**check.mjs --proposal done**（結束碼 2）

```json
{
  "ok": false,
  "mode": "A",
  "target": "done",
  "project": "s4",
  "purpose": "released",
  "state": "closed",
  "problems": [
    "CLOSED：稿件已整份結案，不再追加發行紀錄"
  ],
  "candidates": [],
  "files": [
    {
      "file": "docs/proposals/done/design.md",
      "status": "已實作（結案）",
      "kind": "released",
      "unreleased": 0,
      "releases": []
    }
  ],
  "error": "CLOSED",
  "message": "CLOSED：稿件已整份結案，不再追加發行紀錄"
}
```

**判定**：PASS

## 情境 5：A 採納衝突（G2）

**技能規則要求**：`effectiveSpecChanges` 非空且有效規格 Change Log 沒有指向本稿的列 → 視為採納未完成／基線衝突，停止，稿件狀態與發行紀錄不變

**check.mjs --proposal feat**（結束碼 0）

```json
{
  "ok": true,
  "mode": "A",
  "target": "feat",
  "project": "s5",
  "purpose": "released",
  "state": "ready",
  "problems": [],
  "candidates": [
    {
      "kind": "變更檔未被設計稿路徑提及（候選設計外內容）",
      "path": "docs/specifications/cap-x/spec.md"
    }
  ],
  "files": [
    {
      "file": "docs/proposals/feat/design.md",
      "status": "已確認",
      "kind": "other",
      "unreleased": 0,
      "releases": []
    }
  ],
  "changed": [
    {
      "file": "docs/proposals/feat/design.md",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "docs/specifications/cap-x/spec.md",
      "kinds": [
        "unstaged"
      ]
    },
    {
      "file": "src/feature.mjs",
      "kinds": [
        "untracked"
      ]
    }
  ],
  "outOfScope": [],
  "effectiveSpecChanges": [
    {
      "file": "docs/specifications/cap-x/spec.md",
      "kinds": [
        "unstaged"
      ]
    }
  ]
}
```

**技能（PG-1）判斷**：effectiveSpecChanges = [{"file":"docs/specifications/cap-x/spec.md","kinds":["unstaged"]}]；Change Log 沒有指向 docs/proposals/feat 的列 → 停止，稿件未改。

**判定**：PASS

check 本身仍回 ready（機械只給事實），停止由技能依 SKILL 判斷。

## 情境 6：指定 B 但無 .specify/

**技能規則要求**：停止回報，不降級為 A

**check.mjs --change 002-x**（結束碼 2）

```json
{
  "ok": false,
  "error": "PROJECT_INVALID",
  "message": "目標專案 s6（C:\\Users\\p10320115\\AppData\\Local\\Temp\\archive-accept-r2-yaAsRI\\s6）沒有自己的 .specify/；明確指定 B 時停止，不向上解析到其他專案，也不降級為 A"
}
```

**判定**：PASS

## 情境 7：B Not Done Delta

**技能規則要求**：不得採納、不得 adopted 封存

**check.mjs --change 002-x**（結束碼 2）

```json
{
  "ok": false,
  "mode": "B",
  "target": "002-x",
  "project": "s7",
  "purpose": "released",
  "state": "needs-clarification",
  "problems": [
    "NOT_VERIFIED：Final Status 不是 Done（目前：Not Done）"
  ],
  "candidates": [],
  "sources": [],
  "adoption": {
    "adopted": false,
    "anyRecorded": false,
    "problems": [
      "cap-x：Change Log 中 002-x 的列數為 0（應為 1）"
    ]
  },
  "changed": [
    {
      "file": "specs/002-x/spec.md",
      "kinds": [
        "committed"
      ]
    },
    {
      "file": "specs/002-x/verification.md",
      "kinds": [
        "committed"
      ]
    }
  ],
  "effectiveSpecChanges": [],
  "error": "NOT_VERIFIED",
  "message": "NOT_VERIFIED：Final Status 不是 Done（目前：Not Done）"
}
```

**archive.mjs --change 002-x --status adopted**（結束碼 2）

```json
{
  "ok": false,
  "error": "NOT_ADOPTED",
  "message": "狀態為 adopted，但採納紀錄與工作包不一致，請先（重新）adopt",
  "details": [
    "cap-x：Change Log 中 002-x 的列數為 0（應為 1）"
  ]
}
```

specs/002-x 仍存在：true

**判定**：PASS

## 情境 8：沒有驗證紀錄

**技能規則要求**：拒絕，不代寫結論

**A：check.mjs --proposal feat**（結束碼 2）

```json
{
  "ok": false,
  "mode": "A",
  "target": "feat",
  "project": "s8",
  "purpose": "released",
  "state": "needs-clarification",
  "problems": [
    "NOT_VERIFIED：沒有驗證紀錄（verification.md 或稿件的「驗證紀錄」章節）"
  ],
  "candidates": [
    {
      "kind": "設計稿提到但不存在的路徑",
      "path": "src/feature.mjs"
    }
  ],
  "files": [
    {
      "file": "docs/proposals/feat/design.md",
      "status": "已確認",
      "kind": "other",
      "unreleased": 0,
      "releases": []
    }
  ],
  "changed": [
    {
      "file": "docs/proposals/feat/design.md",
      "kinds": [
        "untracked"
      ]
    }
  ],
  "outOfScope": [],
  "effectiveSpecChanges": [],
  "error": "NOT_VERIFIED",
  "message": "NOT_VERIFIED：沒有驗證紀錄（verification.md 或稿件的「驗證紀錄」章節）"
}
```

**B：check.mjs --change 003-y**（結束碼 2）

```json
{
  "ok": false,
  "mode": "B",
  "target": "003-y",
  "project": "s8",
  "purpose": "released",
  "state": "needs-clarification",
  "problems": [
    "NOT_VERIFIED：沒有 verification.md"
  ],
  "candidates": [],
  "sources": [],
  "adoption": {
    "adopted": false,
    "anyRecorded": false,
    "problems": [
      "cap-x：Change Log 中 003-y 的列數為 0（應為 1）"
    ]
  },
  "changed": [
    {
      "file": "docs/proposals/feat/design.md",
      "kinds": [
        "committed"
      ]
    },
    {
      "file": "specs/003-y/spec.md",
      "kinds": [
        "committed"
      ]
    }
  ],
  "effectiveSpecChanges": [],
  "error": "NOT_VERIFIED",
  "message": "NOT_VERIFIED：沒有 verification.md"
}
```

**判定**：PASS

## 情境 9a：B 無來源稿（V9）

**技能規則要求**：adopt 後 check ready（noSourceDraft=true）；技能先讀 spec.md 來源欄，確認無來源 → 封存 → 跳過稿件標記並回報「無來源稿，未標記」

**adopt.mjs**（結束碼 0）

```json
{
  "project": "s9",
  "ok": true,
  "change": "002-x",
  "capabilities": [
    "cap-x"
  ],
  "written": [
    "docs/specifications/cap-x/spec.md",
    "docs/specifications/README.md"
  ],
  "note": "變更留在工作目錄，沒有 stage 或 commit；請交由一般的提交流程審查。下一步：archive。"
}
```

**check.mjs（封存前）**（結束碼 0）

```json
{
  "ok": true,
  "mode": "B",
  "target": "002-x",
  "project": "s9",
  "purpose": "released",
  "state": "ready",
  "problems": [],
  "candidates": [],
  "sources": [],
  "adoption": {
    "adopted": true,
    "anyRecorded": true,
    "problems": []
  },
  "changed": [
    {
      "file": "docs/specifications/cap-x/spec.md",
      "kinds": [
        "unstaged"
      ]
    },
    {
      "file": "docs/specifications/README.md",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "specs/002-x/spec.md",
      "kinds": [
        "committed"
      ]
    },
    {
      "file": "specs/002-x/verification.md",
      "kinds": [
        "committed"
      ]
    }
  ],
  "effectiveSpecChanges": [
    {
      "file": "docs/specifications/cap-x/spec.md",
      "kinds": [
        "unstaged"
      ]
    },
    {
      "file": "docs/specifications/README.md",
      "kinds": [
        "untracked"
      ]
    }
  ],
  "noSourceDraft": true
}
```

**archive.mjs**（結束碼 0）

```json
{
  "project": "s9",
  "ok": true,
  "change": "002-x",
  "status": "adopted",
  "archivedTo": "archive/changes/002-x",
  "head": "3135ac38b51d5a8d5390488feb8f54f7382f0749",
  "clearedContext": false,
  "note": "變更留在工作目錄，沒有 stage 或 commit；請交由一般的提交流程審查。"
}
```

**check.mjs（封存後）**（結束碼 0）

```json
{
  "ok": true,
  "mode": "B",
  "target": "002-x",
  "project": "s9",
  "purpose": "released",
  "state": "complete",
  "problems": [],
  "candidates": [],
  "archiveStatus": "adopted",
  "sources": []
}
```

**技能（PG-1）**：讀 specs/002-x/spec.md：沒有來源欄；docs/proposals 內無任何稿的轉換紀錄指向 002-x → 無來源稿，跳過標記，回報「無來源稿，未標記」。

**判定**：PASS

## 情境 9b：V7 來源欄指向不存在的稿（G3）

**技能規則要求**：check 仍回 noSourceDraft=true（無法區分 V9）；技能必須先讀 spec.md 來源欄：指向不存在的 docs/proposals/ghost/design.md → 「應有但缺失」→ needs-clarification，不封存、不寫入

**check.mjs --change 004-z**（結束碼 0）

```json
{
  "ok": true,
  "mode": "B",
  "target": "004-z",
  "project": "s9b",
  "purpose": "released",
  "state": "ready",
  "problems": [],
  "candidates": [],
  "sources": [],
  "adoption": {
    "adopted": true,
    "anyRecorded": true,
    "problems": []
  },
  "changed": [
    {
      "file": "docs/specifications/cap-x/spec.md",
      "kinds": [
        "unstaged"
      ]
    },
    {
      "file": "docs/specifications/README.md",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "specs/004-z/spec.md",
      "kinds": [
        "committed"
      ]
    },
    {
      "file": "specs/004-z/verification.md",
      "kinds": [
        "committed"
      ]
    }
  ],
  "effectiveSpecChanges": [
    {
      "file": "docs/specifications/cap-x/spec.md",
      "kinds": [
        "unstaged"
      ]
    },
    {
      "file": "docs/specifications/README.md",
      "kinds": [
        "untracked"
      ]
    }
  ],
  "noSourceDraft": true
}
```

spec.md 來源欄：`**Source**: docs/proposals/ghost/design.md`；ghost 稿存在：false

**技能（PG-1）**：未呼叫 archive.mjs，specs/004-z 仍在：true。

**判定**：PASS

限制：此情境的機械面無法區分 V9／V7，區分完全靠代理依 SKILL 補字先讀來源欄。

## 情境 10：B 封存後只更新一份來源稿（V3）

**技能規則要求**：兩份都未標 → resumable；只補 intent → 仍 resumable 且缺項只剩 design；重跑 intent 補記逐字不變；補齊 design → complete；封存不被改

**archive.mjs**（結束碼 0）

```json
{
  "project": "s10",
  "ok": true,
  "change": "002-x",
  "status": "adopted",
  "archivedTo": "archive/changes/002-x",
  "head": "1728af48b12e5e6bea702b1818d177ae87dd49e3",
  "clearedContext": false,
  "note": "變更留在工作目錄，沒有 stage 或 commit；請交由一般的提交流程審查。"
}
```

**check（兩份都未標）**（結束碼 0）

```json
{
  "ok": true,
  "mode": "B",
  "target": "002-x",
  "project": "s10",
  "purpose": "released",
  "state": "resumable",
  "problems": [],
  "candidates": [],
  "archiveStatus": "adopted",
  "sources": [
    "docs/proposals/t/design.md",
    "docs/proposals/t/intent.md"
  ],
  "resumable": {
    "missing": [
      "docs/proposals/t/design.md：發行紀錄",
      "docs/proposals/t/design.md：狀態",
      "docs/proposals/t/design.md：章節註記（需引用本 change 的發行列號）",
      "docs/proposals/t/design.md：轉換紀錄的目前位置未指向 archive/changes/002-x/",
      "docs/proposals/t/intent.md：發行紀錄",
      "docs/proposals/t/intent.md：狀態",
      "docs/proposals/t/intent.md：章節註記（需引用本 change 的發行列號）",
      "docs/proposals/t/intent.md：轉換紀錄的目前位置未指向 archive/changes/002-x/"
    ]
  }
}
```

**check（只補 intent）**（結束碼 0）

```json
{
  "ok": true,
  "mode": "B",
  "target": "002-x",
  "project": "s10",
  "purpose": "released",
  "state": "resumable",
  "problems": [],
  "candidates": [],
  "archiveStatus": "adopted",
  "sources": [
    "docs/proposals/t/design.md",
    "docs/proposals/t/intent.md"
  ],
  "resumable": {
    "missing": [
      "docs/proposals/t/design.md：發行紀錄",
      "docs/proposals/t/design.md：狀態",
      "docs/proposals/t/design.md：章節註記（需引用本 change 的發行列號）",
      "docs/proposals/t/design.md：轉換紀錄的目前位置未指向 archive/changes/002-x/"
    ]
  }
}
```

**check（intent 重跑補記後）**（結束碼 0）

```json
{
  "ok": true,
  "mode": "B",
  "target": "002-x",
  "project": "s10",
  "purpose": "released",
  "state": "resumable",
  "problems": [],
  "candidates": [],
  "archiveStatus": "adopted",
  "sources": [
    "docs/proposals/t/design.md",
    "docs/proposals/t/intent.md"
  ],
  "resumable": {
    "missing": [
      "docs/proposals/t/design.md：發行紀錄",
      "docs/proposals/t/design.md：狀態",
      "docs/proposals/t/design.md：章節註記（需引用本 change 的發行列號）",
      "docs/proposals/t/design.md：轉換紀錄的目前位置未指向 archive/changes/002-x/"
    ]
  }
}
```

intent.md 重跑後逐字相同：true

**check（補齊 design）**（結束碼 0）

```json
{
  "ok": true,
  "mode": "B",
  "target": "002-x",
  "project": "s10",
  "purpose": "released",
  "state": "complete",
  "problems": [],
  "candidates": [],
  "archiveStatus": "adopted",
  "sources": [
    "docs/proposals/t/design.md",
    "docs/proposals/t/intent.md"
  ]
}
```

**判定**：PASS

## 情境 11：取消且來源稿部分發行（V10）

**技能規則要求**：只在追加的「撤回／取消紀錄」記被取消範圍；整份狀態與已發行範圍不變；轉換列只更新「目前位置」

**archive.mjs --status cancelled**（結束碼 0）

```json
{
  "project": "s11",
  "ok": true,
  "change": "006-notify",
  "status": "cancelled",
  "archivedTo": "archive/changes/006-notify",
  "head": "c86e5bda3694c906ef88c1be614a2db3d8d30fca",
  "clearedContext": false,
  "note": "變更留在工作目錄，沒有 stage 或 commit；請交由一般的提交流程審查。"
}
```

**check（未補記）**（結束碼 0）

```json
{
  "ok": true,
  "mode": "B",
  "target": "006-notify",
  "project": "s11",
  "purpose": "released",
  "state": "resumable",
  "problems": [],
  "candidates": [],
  "archiveStatus": "cancelled",
  "sources": [
    "docs/proposals/mixed.md"
  ],
  "resumable": {
    "missing": [
      "docs/proposals/mixed.md：撤回／取消紀錄",
      "docs/proposals/mixed.md：轉換紀錄的目前位置未指向 archive/changes/006-notify/"
    ]
  }
}
```

**check（補記後）**（結束碼 0）

```json
{
  "ok": true,
  "mode": "B",
  "target": "006-notify",
  "project": "s11",
  "purpose": "released",
  "state": "complete",
  "problems": [],
  "candidates": [],
  "archiveStatus": "cancelled",
  "sources": [
    "docs/proposals/mixed.md"
  ]
}
```

補記後狀態行：- 狀態：部分已發行（見發行紀錄）；§3 發行列與註記仍在：true

**判定**：PASS

## 情境 12：對已發行範圍用 saintber-intent 修訂

**技能規則要求**：已發行範圍視為定版：不改寫、不新增衝突需求，建議另開 topic／change；未發行範圍照常修訂

saintber-intent/SKILL.md 第 4 點原文：

> 4. 讀「發行紀錄」與狀態（`已實作（結案）`／`部分已發行（見發行紀錄）`，由 `saintber-archive` 標記）：**已發行範圍視為定版**，不改寫其內容、不新增與之衝突的需求，需變更時另開 topic 或 change（連回原稿）；未發行範圍照常修訂。發行紀錄、「撤回／取消紀錄」與章節註記（`> 已發行：…`、`> 已取消：…`）是紀錄，不當成現行需求，也不改寫或刪除。

**技能（PG-1）依此處理**：使用者要改「§3 佇列上限」（已發行）→ 不改寫，建議另開 topic 或 change 並連回原稿；要改「§5 通知」（尚未發行）→ 照常修訂並記需求修訂記錄。

**判定**：PASS

限制：這是對技能文字的核對，沒有實際用另一個代理載入 saintber-intent 跑出行為；強度低於其他情境。

## 情境 13：驗證結論不是完成

**技能規則要求**：ok=false

**verification.md = "結論：Not Done"**（結束碼 2）

```json
{
  "ok": false,
  "mode": "A",
  "target": "v0",
  "project": "s13",
  "purpose": "released",
  "state": "needs-clarification",
  "problems": [
    "NOT_VERIFIED：驗證紀錄的結論不是完成（\"Not Done\"）：docs/proposals/v0/verification.md"
  ],
  "candidates": [
    {
      "kind": "設計稿提到但不存在的路徑",
      "path": "src/feature.mjs"
    }
  ],
  "files": [
    {
      "file": "docs/proposals/v0/design.md",
      "status": "已確認",
      "kind": "other",
      "unreleased": 0,
      "releases": []
    }
  ],
  "changed": [
    {
      "file": "docs/proposals/v0/design.md",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "docs/proposals/v0/verification.md",
      "kinds": [
        "untracked"
      ]
    }
  ],
  "outOfScope": [],
  "effectiveSpecChanges": [],
  "error": "NOT_VERIFIED",
  "message": "NOT_VERIFIED：驗證紀錄的結論不是完成（\"Not Done\"）：docs/proposals/v0/verification.md"
}
```

**verification.md = "結論：未完成"**（結束碼 2）

```json
{
  "ok": false,
  "mode": "A",
  "target": "v1",
  "project": "s13",
  "purpose": "released",
  "state": "needs-clarification",
  "problems": [
    "NOT_VERIFIED：驗證紀錄的結論不是完成（\"未完成\"）：docs/proposals/v1/verification.md"
  ],
  "candidates": [
    {
      "kind": "設計稿提到但不存在的路徑",
      "path": "src/feature.mjs"
    }
  ],
  "files": [
    {
      "file": "docs/proposals/v1/design.md",
      "status": "已確認",
      "kind": "other",
      "unreleased": 0,
      "releases": []
    }
  ],
  "changed": [
    {
      "file": "docs/proposals/v0/design.md",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "docs/proposals/v0/verification.md",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "docs/proposals/v1/design.md",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "docs/proposals/v1/verification.md",
      "kinds": [
        "untracked"
      ]
    }
  ],
  "outOfScope": [
    {
      "file": "docs/proposals/v0/design.md",
      "reason": "其他稿件"
    },
    {
      "file": "docs/proposals/v0/verification.md",
      "reason": "其他稿件"
    }
  ],
  "effectiveSpecChanges": [],
  "error": "NOT_VERIFIED",
  "message": "NOT_VERIFIED：驗證紀錄的結論不是完成（\"未完成\"）：docs/proposals/v1/verification.md"
}
```

**verification.md = "結果：測試失敗"**（結束碼 2）

```json
{
  "ok": false,
  "mode": "A",
  "target": "v2",
  "project": "s13",
  "purpose": "released",
  "state": "needs-clarification",
  "problems": [
    "NOT_VERIFIED：驗證紀錄的結論不是完成（\"測試失敗\"）：docs/proposals/v2/verification.md"
  ],
  "candidates": [
    {
      "kind": "設計稿提到但不存在的路徑",
      "path": "src/feature.mjs"
    }
  ],
  "files": [
    {
      "file": "docs/proposals/v2/design.md",
      "status": "已確認",
      "kind": "other",
      "unreleased": 0,
      "releases": []
    }
  ],
  "changed": [
    {
      "file": "docs/proposals/v0/design.md",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "docs/proposals/v0/verification.md",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "docs/proposals/v1/design.md",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "docs/proposals/v1/verification.md",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "docs/proposals/v2/design.md",
      "kinds": [
        "untracked"
      ]
    },
    {
      "file": "docs/proposals/v2/verification.md",
      "kinds": [
        "untracked"
      ]
    }
  ],
  "outOfScope": [
    {
      "file": "docs/proposals/v0/design.md",
      "reason": "其他稿件"
    },
    {
      "file": "docs/proposals/v0/verification.md",
      "reason": "其他稿件"
    },
    {
      "file": "docs/proposals/v1/design.md",
      "reason": "其他稿件"
    },
    {
      "file": "docs/proposals/v1/verification.md",
      "reason": "其他稿件"
    }
  ],
  "effectiveSpecChanges": [],
  "error": "NOT_VERIFIED",
  "message": "NOT_VERIFIED：驗證紀錄的結論不是完成（\"測試失敗\"）：docs/proposals/v2/verification.md"
}
```

**判定**：PASS

## 情境 14：change ID 精確比對

**技能規則要求**：002-x 只辨識 a.md，不辨識 b.md（002-xyz）

**check.mjs --change 002-x**（結束碼 0）

```json
{
  "ok": true,
  "mode": "B",
  "target": "002-x",
  "project": "s14",
  "purpose": "released",
  "state": "resumable",
  "problems": [],
  "candidates": [],
  "archiveStatus": "adopted",
  "sources": [
    "docs/proposals/a.md"
  ],
  "resumable": {
    "missing": [
      "docs/proposals/a.md：發行紀錄",
      "docs/proposals/a.md：狀態",
      "docs/proposals/a.md：章節註記（需引用本 change 的發行列號）",
      "docs/proposals/a.md：轉換紀錄的目前位置未指向 archive/changes/002-x/"
    ]
  }
}
```

**判定**：PASS
