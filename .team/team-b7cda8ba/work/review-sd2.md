# SD2-1 設計獨立審閱：saintber-archive（r3–r9）

> **最新結論（2026-10-16）：r9 設計審閱通過。SD2-R1–R11 均已收斂，沒有待人工裁決事項，可交 PM 驗收並安排實作。此為設計審閱，不代表程式、安裝或行為驗收已完成。**
>
> 最終核對稿：docs/proposals/saintber-archive/design.md r9；SHA-256：f849cb9748848d2c67ec8f4200739eb353ea09a7340d42a2d7fb4f31dae47765。以下保留 r3 初審與各次複審歷程；最新結論優先看本段及文末結案表。

- 派工：task-5；團隊：team-b7cda8ba；審閱者：SD2-1（只審閱，由 SD1 修改設計）。
- 日期：2026-10-16。
- 審閱基準：docs/proposals/saintber-archive/design.md r3；讀取內容 SHA-256：05049c69683efb46789a32baac9cab9b83f2d9a7beaa171b7ddc9568cf03691d。
- 初審結論：**需修改後複審，暫不建議開始實作**。D1–D8 的選擇大致符合 PM 轉述的使用者裁決；目前主要問題是流程順序、狀態分支與恢復語意互相衝突，並非要求推翻使用者裁決。
- 本次沒有修改設計、腳本、安裝狀態或有效規格，沒有執行 adopt/archive、安裝、stage/commit。程式能力僅以唯讀原始碼核對，不宣稱已執行驗證。

## 已獨立確認的事實

1. 上游實際安裝目錄為 C:/Users/p10320115/AppData/Roaming/uv/tools/specify-cli/Lib/site-packages/；可見 specify_cli-1.1.0.dist-info，專案固定版本 tooling/speckit/UPSTREAM_VERSION 亦為 1.1.0。
2. specify_cli/extensions/__init__.py:72 確為 EXTENSION_COMMAND_NAME_PATTERN = re.compile(r"^speckit\.([a-z0-9-]+)\.([a-z0-9-]+)$")。:484–498 會修正可識別的舊名稱或拒絕；:654–673 只修正兩段式 speckit.command 或 hub.command。saintber-archive 作為 primary name 會被拒絕，並不會直接自動改成 speckit.hub.archive。
3. **有 alias 例外**：同檔 :500–501、:1090–1094、:1137–1139 明說 alias 不受 primary name pattern 約束，仍需安全相對路徑。故「正式 command name 不能用 saintber-archive」正確；「上游完全無法註冊此呼叫名稱，所以必須自有安裝器」過強。採自有安裝器仍符合 D1/D8 不留雙入口的既定裁決。
4. tooling/speckit/extension/scripts/archive.mjs:25 直接 import adopt.mjs 的 readWorkPackage/AdoptError；其他相依為 project、git、requirements、markdown、safety。adopt.mjs:24 另依賴 lib/spec-index.mjs；context.mjs 也使用共用 project。共用正本拆出後必須同時保住這些 import graph。
5. archive.mjs:227–243 已有 Manifest 驗證及 alreadyArchived 重試分支；:249–252 以 adoptionState 阻擋未採納/狀態衝突。它不是來源稿發行紀錄的恢復機制。:219–220、:254 起會封存正式 docs/intent/<change> 到 inputs，之後移除來源；不可在腳本成功後再去修改封存的正式 Intent。
6. 兩專案現有 .specify/integration.json 均為 1.1.0、已安裝 Claude/Codex、預設 Claude；.registry 均已有 hub 擴充及兩代理註冊記錄。遷移須逐專案逐代理核對。tooling/speckit/install.mjs:62–71 是切換代理並呼叫上游 extension add，再還原預設；沒有共用 lib 組裝步驟。

## 審閱議題（依嚴重度）

### SD2-R1｜高：A 流程在採納完成前先宣告發行/結案

- 位置：設計 :98–103（§4 步驟 3/4）、:141；相對規則為 development-workflows.md:116–127（§4.2 先採納、後結案）與 POL-SPEC-001 R5/R9a（specification-lifecycle.md:56–58、:84–89）。
- 問題：先寫已發行/已實作，才「提示並引導」手動採納；若 baseline 衝突、採納未做或尚未留下採納紀錄，稿件已顯示完成，違反本設計 :7「只標已實作並採納範圍」。
- 建議：先檢查驗證與偏離；有規格影響時，先確認 R9a 的安全套用、Change Log 與採納紀錄完成，再寫發行/結案 metadata。尚待採納就回報待辦且不標發行；不影響有效規格才直接走標記。表格實際欄名是「有效規格」，§4 的「採納欄」也需對齊。
- 驗收：A 採納未完成/基線衝突，狀態與發行紀錄均不應提前變成已發行。

### SD2-R2｜高：cancelled/superseded 與共通完成門檻、發行後處理互相衝突

- 位置：設計 :94、:108–110 與 :161。
- 問題：§3 說所有 archive 都要驗證完成且「沒有驗證紀錄就不 archive」；POL-SPEC-001 R4/R6（:54、:65）允許取消/被取代直接封存。草稿取消常沒有 Done 驗證。另一方面 §5 步驟 3 對所有封存成功都追加發行列，與 §7 已撤回不標已發行相矛盾。
- 建議：先依 adopted/cancelled/superseded 分支。只有 adopted 範圍適用完成/驗證/採納門檻及發行紀錄；cancelled/superseded 保留既有腳本狀態衝突檢查，保存原因與位置，**不宣告實作完成、不新增已發行範圍**。取消所需的安全檢查不可誤寫成實作完成檢查。
- 驗收：無 verification/未 Done 的取消與被取代工作包仍能按原腳本規則封存，來源只記取消/被取代位置與原因。

### SD2-R3｜高：B 封存成功、稿件更新失敗後，沒有可續做的路徑

- 位置：設計 :89–94、:108–111、:118、:171、:202–206。
- 問題：腳本成功就移除 specs/<change>/；此後任一稿件/連結寫入失敗，重跑不符合 archive-B 的「有 specs」條件，也不能按 A 重新發行。§8/§9 又拒絕已封存/已結案，§6 每次追加會重複寫列或把重跑日期當發行日期。現有 alreadyArchived 只保證工作包搬移可重試，無法保證新技能後處理可重試。
- 建議：定義已封存但 metadata 未完成的續做分支：以原 change、封存狀態、Manifest 驗證和來源/範圍對照重新辨識；不再 adopt、不回復或修改封存；只完成缺少的來源 metadata/連結。相同 change+來源角色+範圍的既有發行事實不重複追加、不改日期。遇部分寫入/他人改動時停止受影響檔案並報告完成/未完成項，勿聲稱整體成功。
- 驗收：腳本成功後第一次來源寫入失敗、只更新一份 intent/design 後中斷、已存在同一發行列、封存被竄改、重跑來源不存在等情境。

### SD2-R4｜中：既有「已轉為 change」與 D5 發行 metadata 的一次性例外未明定

- 位置：設計 :92、:160、:171、:202–206；development-workflows.md:51 將「已轉為 change」列為結案歷史，但 :372–373 允許位置/來源證據 metadata 更新。
- 問題：整份轉換的來源早已是結案稿；§7 要它在本次 B archive 後追加發行資訊，§9 卻說不追加到已整份結案稿，§8 又拒絕「已轉換且已封存」。直接實作會誤拒 D5 的標記，或為通過而任意放寬舊歷史保護。§5 的「來源 intent」也未區分早期 proposals/intent 與已移入 inputs 的正式 Intent。
- 建議：明列本次來源稿新發行 metadata 的准入條件/只允許欄位；原需求、轉換日期/範圍保持不變。將 D6 的舊已結案不補與本次 B 完成、R3 續做分開。明確本技能標記哪一種 Intent；若正式 Intent 也在承諾範圍，必須在進入不可變封存前安排 metadata，不能事後改 inputs；若僅標早期來源稿，就明示正式 inputs 不做後寫。
- 驗收：首次 adopted 的已整份轉換來源可記一次新發行 metadata，舊結案稿仍拒絕補標，封存 inputs/Manifest 不變。

### SD2-R5｜中：partial 的來源範圍與工作包完成範圍需分清

- 位置：設計 :91、:107–110、:141–142、:195–198。
- 問題：來源稿僅部分由本 change 實現，可以部分發行；但若「部分」指工作包 Delta 本身尚有未完成/未驗證需求，不能只以選項 c/d 記為尚未發行/另開 topic 就整包 adopted。偏離實作仍在本次交付或 Delta 中時，僅追加待辦不能解除憲章 VI/POL-DOD R6a 的停止採納要求。
- 建議：明列 B 的硬邊界：本工作包擬採納 Delta 必須全部驗證通過並與已採納內容一致；partial 是來源稿的已完成子集。有排除項時先回工作包調整基準、範圍與必要驗證，再採納；另開議題本身不使未批准偏離合法。A 每個標記子範圍亦須有對應的完整驗證與採納證據。
- 驗收：來源稿有未完成其他章節但本 change 完成可部分發行；工作包含 Not Done Delta 不得 adopted archive。

### SD2-R6｜中：共用 lib 的部署組裝與完整相依驗證尚未具體

- 位置：設計 :65–70、:210–214；tooling/speckit/install.mjs:22、:65。
- 問題：現有 installer 原樣將 tooling/speckit/extension 交給上游；將 lib 正本抽出去後，必須說明如何把 common lib 放回「安裝來源」，再由上游安裝，避免直接改已安裝產生物。source tree 測試能 import 不代表獨立安裝後能 import。spec-index.mjs 的去向未列出；hardening 同時 import adopt/archive（:7–10），不能整份移走便宣稱 adopt 測試原封不動。
- 建議：定義 extension 暫存組裝/來源生成步驟與兩安裝單位的完整檔案圖；spec-index 可明列 adopt 專用保留或一併納入正本。一致性檢查列實際輸出檔名/集合，除比對相同檔內容外，亦查缺檔/多檔；新增「已安裝來源」可各自載入/呼叫的隔離測試，archive 不得回指 Hub checkout/adopt 安裝目錄。adopt/context 既有回歸全數保留，只允許搬移/改 import 的結構調整。
- 驗收：只有 archive 安裝的 B fixture 可執行封存腳本；只有 hub extension 安裝可執行 context/adopt；兩者重裝不改對方；所有原案例清單可追蹤。

### SD2-R7｜中：check.mjs 的 A 解析不能沿用強制 .specify 的 B resolver

- 位置：設計 :83、:166–176、:211–214、:221。
- 問題：共用 project.mjs:85–116 對所有解析分支要求 .specify；若 check 直接採用它，無 .specify 的 A 專案會拒絕或從 Tool 回到 Hub。設計尚未寫 check 最小參數/輸出，亦未區分 baseline「有任何修改」與「他人修改」；現有 baselineCheck（adopt.mjs:165–172）只回報任何修改，不辨來源，也無法直接用於已採納後的無衝突判斷。
- 建議：B 保留原 resolver 行為；A/check 根據已確認 project root、當地治理和 workspace 登錄進行解析，禁止向上誤選 Hub/建立 .specify。明列 check 最小 CLI、輸出事實、錯誤/退出碼及不明格式的處理。Git 清單納入 committed/staged/unstaged/untracked，限定本專案/本次目標；有效規格變更只列事實，由證據辨識本次/他人，不宣稱機械辨來源。新增無 .specify 的 Tool 位在 Hub 內與 standalone A 測試。

### SD2-R8｜中：上游命名結論應限縮；不能省略 alias 例外

- 位置：設計 :49–53。
- 問題：pattern 與 primary 驗證正確；但上游允許安全的自由形式 aliases，故「不能以原名由擴充機制註冊」及「必須自有安裝器」並非只靠 pattern 就能推導。對 saintber-archive 這個單段名稱而言，是不能自動修正而會拒絕，與其他舊格式可修正也應分開。
- 建議：改成「不能作為 canonical command；雖可另外建立 alias，本任務 D1/D8 明確選單一 saintber 入口並移除舊入口，因此選自有 installer」。不需重開 D1/D8 裁決。

## D1–D8 的審閱意見

| 裁決 | 意見 |
|---|---|
| D1 直接更名 | 接受。保留原 archive 確定性行為，將技能提升為 A/B 階段入口，符合本次命名/系列訴求。R6/R8 修正的是落地/證據。 |
| D2 部分已發行 | 接受。逐範圍處理符合原意；須補 R5，並將狀態與已發行範圍保護同步至 saintber-intent/design 的讀檔指引與行為情境，而非只更新手冊。 |
| D3 發行紀錄 | 接受欄位方向。pending 可誠實保存未提交證據；R1/R3/R4 需補順序、去重、補 commit 例外與不可改歷史的界線。 |
| D4 check.mjs | 接受唯讀機械/代理語意分工；R7 需明確 A/B 解析、輸出及機械能力邊界，不保證找出全部語意偏離。 |
| D5 B 後來源已實作 | 接受已完整完成的來源範圍對應；部分來源仍須部分已發行。R2/R4 明確排除取消/被取代及舊已結案補標。 |
| D6 舊稿不補 | 接受。不能以新技能回改舊結案/封存；R3 本次中斷恢復與「舊稿不補」須分流。 |
| D7 O1 | 接受。adopt/context 留擴充，不擴大到其他技能重做；R6 需具體交付同源且各自可用的安裝產物。 |
| D8 移除舊入口 | 已取得明示授權，無須再問。先保存兩專案狀態/registry、裝新驗證、再以既有 CLI 移除舊並核對雙代理；保留回復證據與預設整合。 |

## 文件與驗收補強

- §14 的主要手冊範圍足夠，但需補 saintber-intent/SKILL.md、saintber-design/SKILL.md 對「部分已發行」的處理（必要時才改指引，至少列為核對/隔離行為驗收），不可讓其他技能重寫已發行章節。
- POL-SPEC-001 R9a:90 與「本文與 Spec Kit 指令關係」仍指 hub 擴充 adopt/archive。更名後補必要的名稱/責任 metadata 與導覽一致性核對；保留 A 手動採納的規則。ADR-0006/POL-DOC P1 不因本技能自動 Accepted。
- 手冊須如實區分「代理協助更新 metadata」與「封存腳本原子/完整性邊界」；既有 88 項是歷史記錄，不當作本次通過結果。
- §11 新增 R1–R7 的失敗/續做/取消/部分與獨立安裝情境。新技能未測代理與 Gemini 邊界照實列出；不把三入口檔案安裝測試當行為驗收。

## 作者直接質詢與結論追蹤

- 已向 SD1-1 發出 message 事件 ev-sd2-message-1792134839255（已 sent），含採納順序、取消門檻、重試、歷史狀態與 alias 證據。
- 補充 message ev-sd2-message-1792134947516（初次 notify 為 queued，由 watcher 投遞；不自行重送），含共用 lib 組裝、A resolver、正式 Intent、partial 邊界與其他技能狀態。
- 等待 SD1 回覆/修稿後逐項複審；本初審不代作者修改、不自我審閱。
- 目前沒有需要推翻 D1–D8 的新裁決；上述是既定意圖內的設計補全。若正式 Intent 的發行範圍經作者核對仍與既有裁決不明，交 PM 彙整人工裁決，SD2 不直接詢問使用者。

## r4 複審更新（SD2-1，2026-10-16）

SD1 已提供 work/reply-sd1-task5.md，並由作者將設計改為 r4；本節是對該修稿的獨立審閱，不改前述 r3 觀察的歷史。

| 議題 | r4 複審狀態 | 結論 |
|---|---|---|
| R1 A 採納順序 | 已解決 | §4 明確先採納，失敗不改狀態/發行列；確認 Change Log 後才標記，補去重與續做。 |
| R2 取消/被取代 | 實質已解決，需措辭一致 | §3 門檻表與 §6.3 明確豁免 Done/baseline、不新增發行列；§5 概括步驟仍無條件寫偏離/發行，建議直接分支以消除歧義。 |
| R3 後處理續做 | 部分解決 | §5.1 已定義 archived/partial/complete 與冪等；但把 archive.md 的來源路徑當早期稿來源，實際原格式只記 specs/與 docs/intent（archive.mjs:187–192），須改用可核對的 work/spec、inputs metadata 或明確稿件轉換紀錄；不得為此改 archive.md 格式。 |
| R4 歷史/Intent | 部分解決 | §9 已區分已轉換首次發行/部分已發行/舊已結案；舊無發行紀錄仍視為結案，符合 D6。正式 docs/intent 與早期 proposals/intent 的標記範圍尚待明定。 |
| R5 partial 工作包 | 待作者回覆 | 不得以來源的部分發行取代整個擬採納 Delta 的 Done/採納關卡。 |
| R6 共用部署 | 待作者回覆 | 需交代原始碼組裝與完整 import graph，而不是直接改 .specify 安裝產生物。 |
| R7 check A/B | 待作者回覆 | A resolver、baseline 事實/來源判斷與最小 CLI/輸出需明定。 |
| R8 上游命名 | 已解決 | §2.2/§13 已區分 primary 與 alias，採自有 installer 理由回到 D1/D8。 |

r4 額外小項：§6 主標題遺失而接在 §5.1 末句，請由作者復原；§5.1 擬由 check 唯讀呼叫 verifyArchive，但它目前是 archive.mjs:154 的內部函式，須明列提供共用唯讀匯出，不可藉呼叫會寫入/移除來源的 archive() 來充作檢查。

已送作者第三封 message ev-sd2-message-1792135217660，指向本報告並列具體剩餘問題。初次 notify 為 queued，交由 watcher 投遞，不自行重送。

## r5 複審更新（SD2-1，2026-10-16）

作者回覆：work/reply-sd1-task5b.md；設計 r5。

- R4 的標記對象已明確為 docs/proposals 下早期 intent/design；正式 docs/intent 隨腳本進 inputs 後不寫入。此界線不再要求事後改封存，接受。
- R5 已在 §8.4 分辨來源部分與工作包未完成；本 change 全部 Done/已採納才能 adopted，未完成 Delta 必須先調整範圍、驗證、重新 adopt。原則接受。
- R6 已在 §2.3 列共同 import 清單、adopt 專用 spec-index、archive 專用 target，並以 tooling/lifecycle/sync.mjs 同步到兩個受版本控制且自足的安裝來源樹。這是單一正本部署的具體作法，原則接受；一致性比對應限定共同清單，專用檔不是三目錄必須全等的一部分。兩安裝器輸出仍需在驗收證明可各自載入。
- R7 已在 §8.1.1/2 分開 resolver 並定義 CLI、唯讀 JSON、退出碼；仍需把「baseline 變更事實」與「他人來源」的判斷分清，及在 §11 刪除 B 無 Spec Kit 靜默降為 A 的說法。明確指定 B 解析失敗就停止，符合 AGENTS.md。
- D2 相鄰技能狀態傳播已列 §7/§14 並加入行為情境，接受；§6 主標題已由作者補回。
- R3 的來源證據與 verifyArchive 唯讀匯出、R2 的具體分支仍待最後補稿。已送最後清單 ev-sd2-message-1792135393364（sent），包含必要失敗/續做/取消/獨立安裝驗收情境。

## r7 複審更新與最後分支（SD2-1，2026-10-16）

作者已提供 reply-sd1-task5c.md（r6 回覆），並升 r7 整合最後清單；本節以 r7 內容為準。

R1–R8 的主要設計修正均已具體：取消流程有狀態分支、來源追溯承認 archive.md 無 proposals 路徑、verifyArchiveReadonly 明定唯讀匯出且不得呼叫 archive()、committed/staged/unstaged/untracked 只列事實、partial 硬邊界、專用 lib 與共同清單、hardening 按案例追蹤、無 .specify A 的隔離測試與 V1–V7 驗收。接受上述方向。最後核對既有合法輸入，尚有下列 3 個分支需補明：

### SD2-R9｜高：已採納工作包不可無條件再次 adopt

- r7 §5 表格③（:132）寫先由 hub-adopt 完成採納，但合法既有流程是先 hub-adopt、再呼叫 archive。採納已成功後，effective spec 已有本 change 變更，adopt.mjs:165–172/:187 的基線檢查會拒絕重做。
- 修正：先讀 adoptionState；為真且與工作包一致時，直接封存；只有尚未採納且驗證通過才呼叫 adopt，狀態不一致按錯誤處理，不能自動覆蓋。
- 驗收：已採納工作包呼叫新技能，不再次寫有效規格、不因自己的採納變更報 baseline 衝突。

### SD2-R10｜中：沒有早期來源稿是 B 的合法輸入

- r7 §5.1 :147 找不到來源一律釐清；但 development-workflows.md §5.2（:178、:189）明定探索與正式 Intent 選用，可直接以記錄的使用者指示作來源。本任務原始需求也是「有寫作 intent/design 時」才標記，非強制建立早期稿。
- 修正：能以工作包來源證據確認確實沒有早期稿時，跳過稿件發行 metadata，封存完成即可回報；應有稿但缺失/矛盾才 needs-clarification。不代建虛構早期稿。
- 驗收：B 無 proposals/正式 Intent，只有有效記錄的使用者需求來源，仍可採納/封存；有明確指向卻失效的來源仍停止。

### SD2-R11｜中：取消一個 change 不等於整份混合來源稿撤回

- r7 §5 表格⑤（:134）/§6.3（:195）對 cancelled/superseded 一律將來源改為已撤回。來源稿可能已部分發行，或含其他活動 change/未承接範圍；全稿撤回會改變無關範圍狀態，違反逐範圍、其餘保持原狀的既定需求。
- 修正：只記本 change 對應的被取消/取代範圍、原因與位置；保留既有已發行/其他活動範圍；僅來源整份確實撤回時改全稿狀態。
- 驗收：部分已發行來源另有一個取消 change，原發行列、已發行狀態與其餘活動範圍不被抹除。

最後質詢已送 SD1：ev-sd2-message-1792135525345（sent），進度已通知 PM：ev-sd2-progress-1792135525353（sent）。均屬既定範圍補全，不重開 D1–D8。

## 最終結案：r9（SD2-1，task-5）

作者將最後修正寫入 r8、r9；SD2 已再次讀取並核對，**設計審閱通過**。

| 議題 | 最終結論與依據 |
|---|---|
| R1 A 採納順序 | 已解決。§4 先確認 R9a 採納，未完成/衝突不改發行狀態；去重/續做已定義。 |
| R2 取消門檻/發行 | 已解決。§3/§5/§6.3 明確依 status 分支，cancelled/superseded 不要求 Done、不 adopt、不追加發行列。 |
| R3 B 後處理續做 | 已解決。§5.1 明定 Manifest 完整性、真實來源證據、只補缺項、角色/範圍去重與不改日期，明定 verifyArchiveReadonly 純讀取介面；多來源部分中斷可恢復。 |
| R4 歷史/Intent 邊界 | 已解決。§5/§9 限來源早期稿 metadata，正式 inputs 不後寫；首次來源發行、舊結案不補及 partial 分開。 |
| R5 partial 硬門檻 | 已解決。§8.4 工作包擬採納 Delta 必須全部驗證/採納，來源部分不降低門檻；另開待辦不使偏離合法。 |
| R6 共用部署 | 已解決。§2.3 明列共同/專用清單、單一正本與 sync.mjs 同步自足來源樹；§11 保留原案例追蹤與獨立安裝可載入測試。 |
| R7 A/B check | 已解決。§8.1 分 resolver/契約，baseline 只列修改事實；§11 包含 Hub 內無 .specify Tool、standalone A、明確指定 B 失敗停止。 |
| R8 命名證據 | 已解決。primary pattern 與 alias 例外均明確，採自有安裝器依 D1/D8；上游本機 1.1.0 原始碼已獨立核實。 |
| R9 已採納不重 adopt | 已解決。§5③ 以 adoptionState 分已採納/尚未採納/不一致；V8 不重寫有效規格。 |
| R10 無來源稿 B | 已解決。§5/§5.1 區分正面證據確認的無稿與應有稿卻缺失/矛盾；正面證據**或**使用者確認擇一足夠，不強制重問；V9。 |
| R11 混合來源取消 | 已解決。§6.3 只處理取消範圍，保留全稿/既有發行狀態；取消資訊寫追加的「撤回／取消紀錄」，原轉換列只改目前位置，不改舊備註；V10。 |

D1–D8 的審閱意見維持接受；不重開已取得的移除舊入口授權。上游命名、更名相依、共用 lib 與使用者原意/既有流程均已核對。**沒有待決的設計阻礙或新的人工裁決。**

PM/實作角色後續仍須依設計執行：保存 Hub/forge-explorer 安裝與 registry、先安裝新入口驗證後移除舊入口、保留 adopt/context 行為與原回歸案例、執行 §11（含 V1–V10）、同步手冊/兩相鄰技能，留下本次實際驗證紀錄。這些是後續交付工作，本次沒有宣稱已做。

本次僅寫自己的 outbox、review-sd2.md、checkpoint-sd2.md；所有設計稿修正由 SD1 完成。沒有執行安裝、adopt/archive、測試、stage/commit/push。task-5 完成事件交 PM 驗收；PM 的 accept 才是團隊派工驗收。
