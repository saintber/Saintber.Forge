import { HubError } from "../contracts/output.mjs";

export function assertNotRevoked(descriptor) {
  if (descriptor && descriptor.revoked) {
    const { reason, advisoryUrl } = descriptor.revoked;
    throw new HubError(
      "HUB_SOURCE_INVALID",
      `工具 ${descriptor.toolId}@${descriptor.entryVersion} 已被撤銷：${reason}（安全公告：${advisoryUrl}）。既有工具資料已保留，請升級至未撤銷版本或參考公告處置。`,
      {
        toolId: descriptor.toolId,
        entryVersion: descriptor.entryVersion,
        reason,
        advisoryUrl,
      },
    );
  }
}
