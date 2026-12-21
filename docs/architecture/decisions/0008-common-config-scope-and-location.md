# ADR-0008：共通組態的跨專案範圍與固定位置

- 狀態：Accepted
- 決策日期：2026-12-19；記錄及採納日期：2026-12-20
- 核准者：`saintber`，2026-12-19 使用者對話裁決，經 PM 傳達。來源對話尚無可引用 commit（pending）。
- 證據：[需求分析](../../proposals/common-config/intent.md) C1–C12、[直接開發設計](../../proposals/common-config/design.md) §§2–7、[驗證紀錄](../../proposals/common-config/verification.md)；baseline-commit `f5992b30bc072d280cd64cb27abf8975c53b5a9d`。
- 取代範圍：[ADR-0007](0007-hub-cli-npm-distribution-and-contract-updates.md) 的 Hub home 設定位置部分；R11 與其餘首版決策持續有效。

## 背景

Hub 與工具先前各自持有組態讀寫方式。使用者需要讓每個工具在不同專案共用設定，也能指定專案組態與本機 Secret，並統一讀寫及管理機制。原 Hub home 同時承載設定與執行期資料，獨立工具需要固定位置才能共享共通機制。

## 決策

- Windows 採方案 A，固定 global 組態及 Secret 置於 `%LOCALAPPDATA%/saintber`。Hub 執行期資料由既有 home 順序決定；`--home` 或 `SAINTBER_HOME` 不改變固定共通組態路徑。
- global 表示本工具跨專案的基底，project 表示本工具選定專案的基底；每次只選其中之一，再依原始 GUID 疊合可選 Secret。任何層級不相容的 JSON 型別衝突皆停止。
- `sai config` 管理 Hub，自身工具的 `config` 與 `configure` 由工具管理並由 Hub 原樣委派。每個工具使用 Shared 公開契約及自己的最終業務驗證，維持 [POL-INVOKE-001 R11](../../governance/policy/invocation-contract.md)。
- 共通讀寫能力由 Hub 持有版本化 Shared 套件，Hub 與 Probe 為本次已驗證的兩個消費者。舊組態提供明示轉譯方式並保存原資料；task-team 專屬業務整合留後續。

## 結果

已驗證範圍的有效規格見 [common-config](../../specifications/common-config/spec.md) 與 [Hub CLI](../../specifications/hub-cli/spec.md)。固定 global 與 Hub home 分離，獨立工具可透過自身入口存取同一套共通機制；工具間的命名空間及領域驗證維持各自責任。實際 npm 發行尚未在此採納程序執行。
