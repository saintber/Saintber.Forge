# SD2-1 實作與文件獨立審閱（task-7）

- 審閱者：SD2-1；團隊 team-b7cda8ba；日期 2026-10-16。
- 依據：設計 r9、PG 最終檢查點、交付 verification、Hub/forge-explorer 適用治理。
- **本輪審閱已完成：要求修正後複審，實作尚未通過；以文末結案結論為準。** 初版全測試雖過，獨立探針仍重現缺陷；PG 已收到質詢並在修復，下面的初版結果不冒充修正版結果。
- 唯讀範圍：未修改 PG 原始碼、設計、文件、安裝產物或索引。測試/變異僅在系統暫存隔離副本及其 fixture，自己的報告/證據放在 .team。未 stage/commit/push。
- 初版隔離副本：C:\Users\p10320115\AppData\Local\Temp\saintber-sd2-impl-VMrye6；腳本與完整結果：work/sd2-impl-audit/。

## 獨立驗證

| 項目 | 初版結果 | 證據 |
|---|---|---|
| hub 全測試 | 61/61 通過 | sd2-impl-audit/tests-hub.txt |
| archive 全測試 | 50/50 通過 | sd2-impl-audit/tests-archive.txt |
| 3 安裝器＋sync | 49/49 通過 | sd2-impl-audit/tests-installers.txt |
| 舊 88 案例逐項比對 | 87 同名案例的主體除空白外完全一致；原複合穿越案例拆 adopt/archive，未整案遺失 | test-inventory.json、test-body-compare.json |
| 封存相容 | archive() 主流程及 readWorkPackage/verificationPassed/adoptionState 與 backup 逐字相同；新增唯讀匯出 | 與 backup-install/hub 的內容比對 |
| 核心受管檔 | Hub、forge-explorer integration status 均 modified=0/missing=0；registry 雙代理只剩context/adopt；舊入口均不存在 | products.json、integration-hub.txt、integration-forge.txt |
| 新技能產物 | 初次觀察 source 修復中，check/draft 的四個副本與 source 暫不同；hash仍對應各自舊安裝內容，需修後重裝複核 | products.json；不是手改產物的證據 |

舊測試唯一小差異：拆分的 archive 穿越案例把原反斜線測資寫成 JS 的退格控制字元，已請 PG 保留原字面值。舊 87 同名測試沒有 assertion 主體遺失；不能僅用 61+50 總數推論這個結論。

## 抽樣變異

變異在隔離副本執行，不觸及原 repo；每次復原後再測。結果是指定案例集合的變異檢查，不宣稱完整 mutation score。

| 變異 | 測試範圍 | 結果 |
|---|---|---|
| 移除 A closed guard | A closed | KILLED（斷言失敗） |
| 移除 B verification guard | V4 | KILLED（斷言失敗） |
| hasAnnotation 永遠 true | A 續做、V3、V10（共3案例） | **SURVIVED**（3/3仍過） |

完整輸出見 mutations.json 與 mutation-*.txt。第三項證明相關測試缺少「只有章節註記缺漏」的反例；V3 原測試本身在稿件沒有註記時仍斷言 complete，不能充分支撐設計的 V3。

## 初版問題與直接質詢

### IMPL-R1｜高：A 前置失敗仍回報可進行

- check.mjs 初版 :175–184 在 problems 已含缺 baseline/verification 時，仍因 Change Log 有指向本稿的列返回 resumable/complete；ok 只依 state 算 true。
- 獨立探針：A_resumable_with_missing_baseline_and_verification → ok=true、state=resumable，problems 同時列兩項缺漏；A_Not_Done → ready/true。
- 應先拒絕未滿足的前置條件；驗證通過須解析真正結論，不能以正文任何 Done/結果 字樣當完成。修正版還須防 Final Status=Not Done、但 Gate A 結果=通過 的情況。
- 初版 V2 主要測唯讀/正向續做，沒有對「採納衝突」斷言實際停止，不能單靠該標籤聲稱攔截能力。

### IMPL-R2｜高：B 缺少承諾的變更與偏離候選事實

- checkChange 初版不呼叫 changedFiles，只有 A 產出 changed/candidates/effectiveSpecChanges；與設計 §8.1 兩流程的機械事實承諾及 README 相差。
- 探針 B_changed_file_facts 新增 src/extra.mjs，回報 ready、candidates=[]、沒有 changed 欄。
- 應依工作包 baseline 與 spec/plan 路徑產出相同層次的事實；機械不下語意偏離結論，但不能缺漏清單。

### IMPL-R3｜高：補記完成與識別鍵過寬，會誤報 complete

- 初版 B 封存後只看任一發行列與狀態，未驗證章節註記、正確封存連結及本 change 對應範圍；draft.mjs 的任一格 includes(change) 會把 002-xyz 當作 002-x。
- 探針 B_prefix_release_is_wrong_change 與 B_missing_annotation_and_stale_link_and_wrong_scope 均回 complete/true。
- 修復須依實際「對應 change」欄與來源角色/範圍，不用任意儲存格/任意已發行註記/任意 archive/changes/ 路徑當證據；A 採納路徑 includes(topicRel) 也會把 feat-extra 誤認 feat。
- 要補負例與重跑變異；保留舊正例同時修正原測試過弱的 complete 假設。

### IMPL-R4｜中：行為驗收與 G4 的交付界線

- PG 誠實列出 G1–G3 補字後未重跑、Codex/Gemini 未實機、forge未獨立行為驗收，這些不是隱瞞。但 G1/G2/G3 分別涉及已涵蓋檔案的語意偏離、採納未完成、來源缺失，會改變關鍵停止條件；12/12 是舊版提示詞結果，不能直接當最後版本結果。
- 已請提供原始行為報告/fixture/輸出並重跑受影響情境，將可重現證據保存在團隊成果而非只寫「暫存檔不附」。這些證據不需提交全部，但 PM 必須能核對。
- G4 不可整體稱設計外：A 冪等/續做、依本次範圍核對在設計 §4/§5.1/§8.1 已存在。哪些需代理判斷、哪些機械支援不足應分清；語意無機械鎖的限制不能替代已承諾的機械事實/狀態。

### IMPL-R5｜中：CLI 已知拒絕的 JSON 契約

- 設計 §8.1.2 承諾已知拒絕含 error/message；check() 以 state=closed/needs-clarification 返回的路徑只有 problems，main 直接印出，只有 throw/catch 路徑才提供 error/message。
- 應統一或在設計/契約取得相符調整；至少對 missing proposal、closed、NOT_VERIFIED 等拒絕以 CLI 結束碼與具體欄位做斷言，不能只驗證 state。

### IMPL-R6｜低：文件與索引現況

- Git index 已有 git mv 導致的兩個 R100 與一個 D；verification 的「沒有stage」不完全準確，應明示預期索引副作用，不能為了文書一致自行清索引。
- 獨立核對無法證明「歷史上未手改」的動作來源，只能證明當下產物是否等於安裝器輸出、受管hash是否一致，以及可重現的安裝/狀態證據；最終報告按此誠實表述。

## 使用者裁決與相鄰技能範圍

- 命名 D1、D7 adopt/context 留擴充、D8 移除舊入口與備份位置符合設計；archive 的確定性主流程保持，A/B入口與唯讀check已交付。
- SKILL 對已發行定版、逐範圍、非版本號、偏離提醒、舊稿不補、部分來源/完整Delta、歷史不回改等的文字方向符合 r9；實際停止條件/補記證據缺陷見上。
- intent/design 的新增第4點只要求核對發行/取消紀錄、保護已發行範圍與其他未發行範圍，屬 r9 §7/§14 明確範圍；沒有把 ADR-0006 轉為 Accepted，也未擴張為強制 Policy。
- 手冊與 README 已有新命名、A/B分工、Codex/Gemini限制及 ADR-0006 Proposed 說明。D2/D4/D5/D6 的交付是否完成仍需以上缺口修復與最後驗證。

## 進行中

- 已直接質詢 PG：ev-sd2-message-1792139008716、1792139173371、1792139291387、1792139396249；已通知 PM進度。
- PG 正修復 check/draft/tests，最終結論待修正版定向複驗與產品重裝一致性；本報告先保存可審查的初版發現，後續附上解決狀態。

## V1–V10 的實際覆蓋判讀（初版）

| 驗收 | 對應測試/證據 | 能證明與不能證明的部分 |
|---|---|---|
| V1 取消無驗證 | check.integration V1、舊 archive 整合 | 檢查豁免與已採納 STATUS_CONFLICT 有負例；來源稿實際寫成已撤回/保留部分範圍需技能行為驗收。 |
| V2 A採納衝突 | A續做/唯讀案例、行為5 | 原自動化沒有真正造出衝突再驗證停止；重現 R1，因此原對照表過於寬鬆。 |
| V3 中斷續做 | check.integration V3與封存層 | 有雙稿逐步補記與封存竄改負例；原 complete 假設漏章節/連結，annotation變異存活。 |
| V4 未完成Delta | check.integration V4 | 有明確 Not Done 負例，移除 guard 會失敗，具攔截能力。 |
| V5 獨立安裝 | install.test、standalone.integration、sync | 安裝版可載入/CLI與無跨checkout import；已獨立重跑通過。 |
| V6 B無.specify | check.integration V6 | API拋錯與CLI code=2均有斷言；已重跑通過。 |
| V7 來源缺失/矛盾 | 行為9，無完整機械關係解析 | noSourceDraft 只是無轉換列，不代表來源不存在；需讀spec來源，最後提示詞G3未重跑。 |
| V8 已採納跳過 | check.integration V8、行為9 | adoption=true與採納後Delta竄改會停有斷言；不重adopt的動作由技能行為確認。 |
| V9 無來源稿 | check.integration V9、行為9 | 自動化只檢查sources=[]/noSourceDraft=true；是否有正面無稿證據仍由代理判斷，G3更動後須補驗。 |
| V10 部分發行+取消 | check.integration V10、行為11 | 自動化檢查紀錄缺漏，但腳本唯讀，未覆蓋代理實際保留整份partial狀態；以最後提示詞行為驗收補足。 |

G4 應拆開評估：本設計已承諾 A 冪等/續做與逐範圍保護，技能目前有「先查相同列」指引，**缺少全面機械狀態鎖本身不是新缺陷**；但 check 的 ready/complete 必須和它實際可核對的證據相符。changed/candidates 以整個專案列事實帶來並行雜訊，可如實列限制、由代理讀本次範圍辨識；不可因此漏掉 B 的整份事實輸出，亦不可把已承諾的補記證據核對都稱設計外。

## IMPL-R7｜高：V6 在 Hub 內的未初始化 Tool 會向上誤選 Hub

- 新 target.mjs 的 B 分支直接呼叫會向上找 .specify 的 resolveProject，沒有先核對確認的 Tool 邊界；原 V6 只有 standalone fixture，父層沒有 Hub，無法揭露此問題。
- **已實際重現**：workspace 內登錄 tool-b、有自己的 AGENTS/docs、沒有 .specify；父 Hub 有 .specify 且有 002-x 工作包。從 tool-b 指定 change=002-x、purpose=withdrawn，回傳 ok=true、mode=B、project=hub、state=ready。
- 預期應停止，不選 Hub。只須在新 target 的 B 入口保護既定專案邊界，不應修改 O1 所保留的 adopt/context resolver 行為。
- 證據：sd2-impl-audit/boundary-probe.json（fixture 在系統暫存目錄）；已直接質詢 PG。此為 r9/V6 與 AGENTS 的既有要求，不是新需求。

## 本輪結案結論（獨立審閱完成；實作尚未通過）

**結論：要求修正後複審，不能將 task-7 的完成視為 saintber-archive 交付通過。** 本輪已完成指定七個面向、逐項舊測試對照、全量初版測試與抽樣變異，並完成第一輪修正版定向複驗。PG 還在依 PM 指示補做與修復；後續來源變更不被本輪既有通過數字自動涵蓋。

### 已確認改善

- PG 的第一輪修正版，SD2 獨立在另一份快照重跑 check.integration + check-review，**26/26 通過**；證據 recheck-tests.txt。該快照 check SHA-256：355f7e6bea56bb18bb1f74d695a2780c088243799177655cf281c51c8ac8c02b。
- 原「缺 baseline/驗證卻 resumable」與單純 Not Done 探針已改為 needs-clarification；B 已輸出 changed/candidates，加入 src/extra.mjs 可被列出；002-x/002-xyz 前綴及缺註記/舊連結案例已不再 complete。見 recheck-probes.json。
- 對同一個 hasAnnotation 永遠 true 變異，新增負例能夠將其 **KILLED**（check-review 的 B complete 案例斷言失敗）；mutation-annotation-recheck.txt。這證明新增負例比初版更有效，並非僅增加總數。
- 最後一次產物觀察（products-observation-2.json）：Hub/forge-explorer 的 archive（各23檔）、intent/design（各3檔）均與安裝器 outputs() 及受管 hash 相符。核心 0/0、registry/舊入口結果見原觀察。這支持目前內容可由安裝器重現；不宣稱能以位元組比對證明過去從未手改。
- PG 已將第一輪行為報告保存；第二輪 behavior-acceptance-report-round2.md 有真實 check/archive/adopt 逐字輸出與 fixture 路徑，包含 G1–G3、V1–V10 與新增負例。其首頁明說「稿件編輯由 PG-1 本人依 SKILL 手動執行，不是獨立代理判斷」，情境12亦明說只核對文字，應按此強度陳述，不能泛稱所有情境均經獨立代理實機行為驗收。

### 仍需修復或補完的明確項目

1. **IMPL-R1 未完全解決（高）**：修正版獨立探針 A_final_Not_Done_but_Gate_A_passed，verification 為 Final Status=Not Done、Gate A 結果=通過，仍 ready/ok=true。任意正向結果行不能覆蓋最終失敗。結案來源觀察（final-code-observation.json）仍保留此解析方式。
2. **IMPL-R3 未完全解決（高）**：A_other_topic_path_prefix，只有 feat-extra 的採納列，檢查 feat 卻回 resumable，因 adoptionRowsPointingTo 使用 includes。B 對實際「對應 change」欄、正確 archive/changes/<change> 位置、範圍/章節的證據仍不能以任一儲存格、任一註記或任一 archive/changes/ 字樣代替。PG 回覆也明列未做範圍涵蓋判斷；應明確提供足夠事實並使 complete 與承諾相符。
3. **IMPL-R7 專案隔離（高）**：已實測 root=無自身 .specify 的 Tool 時會 project=hub/ready。新增 target B 分支須先保護確認的 Tool 邊界；原 standalone V6 不足，需加父 Hub 恰有同 change 的反例。結案來源觀察仍是直接呼叫向上搜尋 resolver。
4. **IMPL-R5 JSON 契約（中）**：closed/正常返回的 needs-clarification 仍缺 error/message；最後來源觀察的 check return 仍只依 r.state 與 problems 生成結果。應補 CLI 拒絕欄位反例。
5. **G4 與最後交付證據（中）**：PM 已明示原設計範圍，要求補做 A 既有發行範圍輸出、changed/candidates 範圍核對、回歸測試、全套重跑與重裝。第二輪報告可見 files[].releases/outOfScope，表示已有後續實作，但 SD2 這輪 26 項快照與初版160項結果**不涵蓋這些最後改動**，須由 PG 完成並提供結果後再複審。
6. **文件事實收尾（低/中）**：verification 仍須更新最新修復/測試數字、G4 的原設計內分類、行為第二輪的真實驗證強度；git mv 已有索引變更，不能寫完全沒有stage。Codex/Gemini未實機與 ADR-0006 Proposed 的揭露保持正確。不要為消除這條發現而清理他人索引。

### PM 可直接採取的下一步

由 PG 繼續修復上述既定範圍，補反例及最後版本的全套/行為/安裝產物證據，再指派 SD2 定向複審。**沒有需要新增使用者裁決的項目，也不建議放寬原設計使缺陷合理化。** 第二輪演練已補部分證據，但不能覆蓋仍能重現的失敗反例。

本次審閱未改任何實作/設計/安裝產物；所有修改由 PG 完成。報告與 checkpoint 留在 .team，勿納入提交。
