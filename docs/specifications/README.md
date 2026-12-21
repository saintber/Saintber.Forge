# Hub 有效規格索引

有效規格依 capability 放在 `<capability>/spec.md`，只記已驗證並採納的現行行為；同一 capability、requirement ID 只有一個有效定義。

目前有三份 Hub 有效規格：[`task-team`](task-team/spec.md)、[`hub-cli`](hub-cli/spec.md) 與 [`common-config`](common-config/spec.md)，皆依 R9a 手動採納；證據等級逐條標示，實機範圍有限。[`001-stage1-speckit-extension`](../../specs/001-stage1-speckit-extension/spec.md) 是未採納工作包，完整擴充設計仍待使用者確認；不要把它或設計快照直接複製成現況。

## Capability 索引

| capability | owner | 一句話說明 | 最後採納 | 規格 |
|---|---|---|---|---|
| `task-team` | hub | 按任務啟動並協調 AI 團隊：角色、模型與可選思考深度由組態決定、PM 唯一對口、主動回報、擴充需同意（repo 開發輔助工具） | `task-team-thinking-depth`（R9a 手動採納，2026-10-19） | [spec.md](task-team/spec.md) |
| `hub-cli` | hub | `saintber`／`sai` 共用入口：路由與委派、入口取得與驗證、第三方同意、狀態與維護命令；含範例工具 `probe` | `common-config`（R9a 手動採納，2026-12-20） | [spec.md](hub-cli/spec.md) |
| `common-config` | hub | 版本化共通組態讀寫及來源疊合，共通管理 API；Hub 與 Probe 已整合 | `common-config`（R9a 手動採納，2026-12-20） | [spec.md](common-config/spec.md) |

規則見 [規格生命週期](../governance/policy/specification-lifecycle.md)，使用範圍見 [ADR-0002](../architecture/decisions/0002-migration-delivery-scope.md)。
