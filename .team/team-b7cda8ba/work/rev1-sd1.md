# SD1 修訂任務 task：依使用者裁決修訂 docs/proposals/saintber-archive/design.md（先於 SD2 審閱）
使用者裁決：
- D1 改為「直接更名」：不採包裝方案 Z。`speckit-hub-archive` 要更名成 saintber-archive 並更新說明文件。
  * 使用者原文：「直接更名至 saintber 系列，跟 saintber-intent / saintber-design 一樣成為工作流的一部分，記得一併調整說明文件」，archive 不應只限 Speckit，直接用需求或設計稿實作也能 archive。
  * 未明確：adopt 是否一併更名/併入？請你分析可行方案（含：上游 Spec Kit extension 安裝註冊名 speckit.hub.* 與 install.mjs、.specify/extensions/hub 內已安裝副本、forge-explorer 副本、88 項測試、舊 Manifest/archive.md 相容、AGENTS.md 與文件引用），列出選項與建議，把「adopt 去向」與任何破壞性影響以 decision-needed 回報 PM，不自行決定。其他部分先依建議完成稿件。
- D2 新增「部分已發行」狀態；D3 接受 §6.1 格式；D4 交付唯讀 check.mjs；D5 接受；D6 接受（舊稿不補）。
請同步更新 §2/§10/§12/§14 與受影響章節，不實作程式。完成送 completed 並附 diff 摘要。
