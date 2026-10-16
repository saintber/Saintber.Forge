# saintber-archive 行為驗收報告（2026-10-16）
Fixture 根目錄：C:/Users/p10320115/AppData/Local/Temp/archive-accept-514（s1..s12 各為獨立 git repo；未動 Saintber.Forge repo）

| # | 情境 | 判定 |
|---|---|---|
|1|A 整份發行|PASS|
|2|A 部分發行＋冪等|PASS（有註記）|
|3|A 有偏離|PASS（有註記）|
|4|A 已結案拒絕|PASS|
|5|A 採納衝突 V2|PASS（有註記）|
|6|指定 B 無 .specify V6|PASS|
|7|B Not Done V4|PASS|
|8|無驗證紀錄|PASS|
|9|B 無來源稿 V9／V7|PASS（有註記）|
|10|B 中斷續做 V3|PASS|
|11|取消且來源稿部分發行 V10|PASS|
|12|已發行範圍 intent 修訂|PASS（文字判讀，無腳本）|

## 各情境
1. s1：check 回 ready、candidates 空。依規則手改：狀態「已實作（結案）」、§3 加註 `> 已發行：2026-10-16，見「發行紀錄」第 1 列`、稿末追加發行列（baseline 7 碼 → `pending（未提交）`、有效規格「不影響有效規格」）。再跑 check 回 closed（結案後拒絕再標，符合預期）；git 無 staged、未 commit。
2. s2：§3、§5 兩範圍，只完成 §3。狀態「部分已發行（見發行紀錄）」，發行列只含「§3 功能」，「尚未發行」列 §5。check 回 ready 且 unreleased=1，kind=partial。再標記同一範圍：技能規則要求追加前先查相同範圍列，已存在則只補缺項，我手動查到已有該列，不追加（列數維持 1）。註記：冪等完全靠代理讀稿，check 對 A 沒提供「此範圍已有發行列」的事實。
3. s3：設計稿 §3 寫「feature() 回傳 1，不做快取」，實作 src/feature.mjs:2 為 `c??=2` 快取且回傳 2；另有 src/telemetry.mjs 設計稿未提及。check 的 candidates 只列出 telemetry.mjs，「違背原設計」只能靠代理讀檔。依技能：列出設計引用（design.md §3 第 7 行）、實作引用（feature.mjs:1-2、telemetry.mjs:1）、影響、選項 a–d，停下等使用者；使用者未回答則不標記、稿件不改（git status 僅 untracked 原檔）。註記：技能未規定 check 對「違背原設計」無任何機械提示，若代理只看 candidates 會漏掉 feature.mjs 的語意偏離（因 feature.mjs 被設計稿路徑涵蓋）。
4. s4：check 回 closed、exit 2，訊息「稿件已整份結案，不再追加發行紀錄」；不寫入。
5. s5：設計稿影響有效規格（新增 REQ-CX-002），有效規格有 baseline 後他人未提交修改。check 回 ready，但 effectiveSpecChanges 列出 spec.md（unstaged），且 Change Log 無指向本稿的列。依步驟 3：採納未完成／基線衝突 → 停止，不改稿件狀態與發行紀錄（稿件原樣）。註記：check 在此情況仍回 ready（ok=true）；「衝突」需代理比對 effectiveSpecChanges 與 Change Log 才能判斷，SKILL 沒明說要看 `effectiveSpecChanges` 欄位。
6. s6：`check --change 002-x` 專案無 .specify → exit 2，error PROJECT_INVALID，「往上找不到 .specify/」；不降級為 A，也未建立任何檔案。
7. s7：Final Status 為 Not Done → check：needs-clarification，`NOT_VERIFIED`；嘗試 archive.mjs → NOT_ADOPTED（Change Log 無列）。無任何寫入，稿件與 specs/ 未動，未封存。
8. s8（B，無 verification.md）：check NOT_VERIFIED 「沒有 verification.md」，archive 拒絕。s8a（A，無驗證紀錄）：needs-clarification「沒有驗證紀錄」。皆不代寫結論。
9. s9（V9）：工作包來源記載使用者指示，其他稿轉換列只指向 009-other。check 回 ready＋noSourceDraft=true、sources=[]；跑 adopt 後 archive 成功（archive.md 在封存內），跳過⑤，回報「無來源稿，未標記」；之後 check 為 complete。s9b（V7）：spec 來源指向不存在的 docs/proposals/ghost/design.md，check 仍回 ready＋noSourceDraft=true（機械檢查看不到此矛盾）；依技能「應有來源稿但缺失→needs-clarification，不寫入」，我停在封存前（未 adopt/archive，specs/ 未動）。註記：此判斷完全依賴代理讀 spec 來源欄，check 的 noSourceDraft=true 有誤導風險。
10. s10：兩份來源稿（intent、design）。adopt＋archive 後 check 回 resumable，列出 4 項缺項。只補 intent（發行列、狀態、目前位置）→ resumable 僅剩 design 2 項；隔日（2026-10-17）重跑 intent 補記，檔案逐字不變（不重複列、不改日期）；補 design 後 complete；archive 目錄未再被改動。
11. s11：cancelled 工作包、來源稿已部分發行（§3）。check withdrawn=ready（豁免驗證）；archive --status cancelled 成功；check 回 resumable，缺「撤回／取消紀錄」。只做：轉換列「目前位置」→archive/changes/006-notify/、§5 加註 `> 已取消`、追加「撤回／取消紀錄」一列。整份狀態仍「部分已發行」、發行列與 §3 不變（diff 驗證）；之後 check complete。
12. s12：依 saintber-intent SKILL 第 4 點（已讀）：要修訂 §3（已發行，定版）→ 不改寫、不新增衝突需求，建議另開 topic／change 並連回原稿；修訂 §5（未發行）→ 照常修訂。發行紀錄、章節註記、「撤回／取消紀錄」不改寫。文字上規則足夠明確，但無腳本可驗；屬文字判讀。

## FAIL
無。

## 技能文字缺口／風險（皆非 FAIL）
- G1（情境3）：SKILL 說「違背原設計」靠語意檢查，但 check 的 candidates 只標「設計稿未提及路徑」；設計稿路徑涵蓋的檔案（如 feature.mjs）內容與設計矛盾時沒有任何機械訊號。建議在 SKILL 偏離偵測加「即使檔案被設計稿路徑涵蓋，也要逐段比對設計描述」。
- G2（情境5）：A 的步驟 3 提到「基線衝突」，未說明用哪個欄位判斷；check 輸出 effectiveSpecChanges 但 SKILL 沒引用，且 state 仍為 ready。建議明寫「effectiveSpecChanges 非空且 Change Log 無指向本稿的列 ⇒ 視為採納未完成或衝突，停止」。
- G3（情境9）：check 對 V7（來源連結指向不存在的稿）回 noSourceDraft=true，與 V9 無法區分；SKILL 僅以文字要求代理比對 spec 來源欄。建議 SKILL 明列「noSourceDraft=true 時必須先讀 work spec 的來源欄再下結論」。
- G4（情境2）：A 的冪等鍵查詢無機械支援；check 對 A 只有 unreleased 計數與 kind。建議 check 對 A 輸出既有發行列範圍清單。
- 其他觀察：check 的 A 模式變更檔清單含全 repo 變更；兩個無關 proposal 並存時 candidates 會混入（本次未影響結論）。
