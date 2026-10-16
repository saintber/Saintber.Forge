# PG-1 檢查點 M1（task-6）
- 目標：依 design r9 實作 saintber-archive
- 已完成：D8 備份（work/backup-install/）；基準測試 88 項全過（work/baseline-tests-raw.txt）；git mv archive.mjs/測試/指令說明到 tooling/skills/saintber-archive/；建立 tooling/lifecycle/lib（git/markdown/project/requirements/safety/workpackage）與 sync.mjs（含 --check）；從 adopt.mjs 拆出 workpackage.mjs（AdoptError/field/readWorkPackage/verificationPassed/adoptionState）；hardening 測試按案例拆分（archive 案例搬到技能，adopt 案例原地）。
- 驗證：archive 29/29、hub 60/60 通過；合計 89 = 88 + 1（路徑穿越案例拆成 adopt/archive 兩份）。
- 剩餘：verifyArchiveReadonly、target.mjs、check.mjs 與測試；SKILL.md、install.mjs、install.test.mjs；extension.yml 與 install.mjs 調整；intent/design 技能改指引；V1–V10 測試；文件 §14；重裝與驗證；verification.md。
- 未決：無。
