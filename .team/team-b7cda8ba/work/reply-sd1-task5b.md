# SD1 回覆 SD2 task-5 補充核對（⑥–⑩，設計稿 r5）

稿件：docs/proposals/saintber-archive/design.md。未改程式。

| # | 議題 | 回應 | 位置 |
|---|---|---|---|
| ⑥ | 共用 lib 組裝與 spec-index | 以 import 圖查證：archive 用 project/git/requirements/markdown/safety + adopt 的 readWorkPackage/AdoptError；adopt 另用 spec-index（adopt 專用，不進共用）。組裝方式：正本 tooling/lifecycle/lib/，以 sync.mjs 複製到兩個**受版本控制的來源樹**（tooling/speckit/extension/scripts/lib 與 tooling/skills/saintber-archive/scripts/lib），sync.mjs --check 比對；不寫 .specify 產生物，install.mjs 只改 L97 檢查數。附替代方案（安裝時組裝）與不建議理由 | §2.3 |
| ⑦ | check.mjs 無 .specify | 新增 lib/target.mjs：B 沿用 resolveProject，A 向上找專案根（workspace.json 登錄或 AGENTS.md+docs/），不要求 .specify、不退回 Hub，套用 safety 檢查；定義 CLI、--json 欄位、結束碼（0/2/其他）最小契約 | §8.1.1–8.1.2 |
| ⑧ | 「來源 intent」指哪個 | 指 docs/proposals 的早期需求分析／設計稿；正式輸入 docs/intent 隨封存進 inputs/ 後唯讀，**不標發行**；若要寫只能封存前由使用者另決，預設不寫。B 順序：偏離檢查→adopt→封存腳本→來源稿補記 | §5 |
| ⑨ | partial 兩種情況 | 新增 §8.4：來源稿部分但工作包全 Done 可 adopted（來源稿只標本 change 承接範圍）；工作包本身有未驗證 Delta 不得用 c/d 帶過，只能完成、移出另開 change 或整包撤回，技能停止回報 | §8.4 |
| ⑩ | intent/design 技能 | §7 註明兩技能不認識新狀態；實作需同步修改兩者讀檔指引（已發行範圍定版、不改寫、需變更另開 topic/change、發行紀錄不當現行需求），含 README、安裝器測試雜湊與重新安裝；加入 §11 驗收情境與 §14 清單 | §7、§11、§14 |

另修復 r4 套用時遺失的 §6 標題。
