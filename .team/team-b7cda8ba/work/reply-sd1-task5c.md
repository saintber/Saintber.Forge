# SD1 回覆 SD2 r4 複審（設計稿 r6）

| 議題 | 處理 | 位置 |
|---|---|---|
| ① §5 無條件偏離檢查／發行列 | §5 改為順序＋依 status 分支表（②前置核對、③採納、④封存、⑤來源稿補記）；cancelled/superseded 豁免驗證與偏離檢查、不採納、不追加發行列、標已撤回 | §5 |
| ② archive.md 無 proposals 路徑 | 承認 archive.mjs:187–192 只記 specs/ 與 docs/intent。來源稿改以：封存 work/spec 與 inputs 的來源 metadata、各稿轉換紀錄「對應 change」列、使用者明指，三者互相一致；找不到／矛盾→needs-clarification。不改 archive.md 格式 | §5.1 |
| ③ verifyArchive 未 export | 搬移時新增純讀取具名匯出 verifyArchiveReadonly（同一實作，不建暫存、不寫不刪）；check 只呼叫它與 adoptionState，不呼叫 archive()；測試：與內部驗證逐案一致、呼叫前後目錄 SHA 不變 | §5.1、§8.1 |
| ④ §6 標題遺失 | 已於 r5 復原，r6 結構核對正常 | §6 |
| ⑤ R5 partial | §8.4 補 B 硬邊界：擬採納 Delta 須全部驗證；部分已發行只是來源稿子集；另開議題不使偏離合法；A 每個子範圍須有完整驗證與採納證據 | §8.4 |
| ⑤ R6 組裝 | r5 已列來源樹同步；r6 補輸出檔名清單、檔案集合比對、獨立安裝隔離測試、hardening 按案例拆分 | §2.3、§11 |
| ⑤ R7 無 .specify | r5 已列 target.mjs 與 CLI 契約；r6 補 baseline 變更清單含 committed/staged/unstaged/untracked 只列事實、不機械辨他人；補 Hub 內無 .specify Tool 與 standalone A 測試 | §8.1、§11 |
| ⑤ 來源 Intent 界線／新狀態傳播 | r5 已明定（§5 開頭、§7、§14）；r6 §5 開頭整合 | §5、§7 |
