import { HubError } from "../contracts/output.mjs";
import { ID_TOKEN_RE } from "../contracts/schema.mjs";
import { isReservedFirstToken } from "./reserved.mjs";

export function buildPrefixTrie(tools) {
  const root = { children: new Map(), tool: null };
  const byToolId = new Map();

  for (const tool of tools) {
    if (!tool || typeof tool.toolId !== "string" || !ID_TOKEN_RE.test(tool.toolId)) {
      throw new HubError("HUB_SOURCE_INVALID", `無效的 toolId：${String(tool?.toolId)}`);
    }
    if (byToolId.has(tool.toolId)) {
      throw new HubError("HUB_SOURCE_INVALID", `重複的 toolId：${tool.toolId}`);
    }
    byToolId.set(tool.toolId, tool);

    if (!Array.isArray(tool.commandPrefix) || tool.commandPrefix.length === 0) {
      throw new HubError("HUB_SOURCE_INVALID", `工具 ${tool.toolId} 缺少 commandPrefix`);
    }
    if (isReservedFirstToken(tool.commandPrefix[0])) {
      throw new HubError(
        "HUB_SOURCE_INVALID",
        `工具 ${tool.toolId} 的前綴第一 token '${tool.commandPrefix[0]}' 與 Hub 保留字衝突`,
      );
    }

    let node = root;
    for (let i = 0; i < tool.commandPrefix.length; i += 1) {
      const tok = tool.commandPrefix[i];
      if (typeof tok !== "string" || !ID_TOKEN_RE.test(tok)) {
        throw new HubError("HUB_SOURCE_INVALID", `工具 ${tool.toolId} 的前綴 token 無效：${String(tok)}`);
      }
      if (node.tool) {
        throw new HubError(
          "HUB_SOURCE_INVALID",
          `工具前綴重疊（祖先/後代衝突）：${tool.commandPrefix.join(" ")} 與 ${node.tool.toolId}`,
        );
      }
      if (!node.children.has(tok)) {
        node.children.set(tok, { children: new Map(), tool: null });
      }
      node = node.children.get(tok);
    }
    if (node.tool) {
      throw new HubError(
        "HUB_SOURCE_INVALID",
        `工具前綴重複：${tool.commandPrefix.join(" ")}（${node.tool.toolId} 與 ${tool.toolId}）`,
      );
    }
    if (node.children.size > 0) {
      throw new HubError(
        "HUB_SOURCE_INVALID",
        `工具前綴重疊（祖先/後代衝突）：${tool.commandPrefix.join(" ")} 與現有子前綴衝突`,
      );
    }
    node.tool = tool;
  }

  return { root, byToolId };
}

function collectSubtreeTools(node, out = []) {
  if (node.tool) out.push(node.tool);
  for (const child of node.children.values()) {
    collectSubtreeTools(child, out);
  }
  return out;
}

export function matchPrefixTrie(trie, tokens) {
  let node = trie.root;
  let matched = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (!node.children.has(tok)) {
      break;
    }
    node = node.children.get(tok);
    matched = i + 1;
    if (node.tool) {
      return {
        kind: "tool",
        tool: node.tool,
        matchedLength: matched,
        remainingArgs: tokens.slice(matched),
      };
    }
  }
  if (matched > 0 && matched === tokens.length && node.children.size > 0) {
    return {
      kind: "group",
      prefix: tokens.slice(0, matched),
      tools: collectSubtreeTools(node),
    };
  }
  return { kind: "none" };
}

/**
 * 解析便利動詞的工具選擇子：先嘗試完整多 token 前綴匹配，否則若第一個 token 是唯一 toolId 也接受。
 */
export function matchToolSelector(trie, tokens) {
  if (!tokens || tokens.length === 0) {
    return null;
  }
  const prefixMatch = matchPrefixTrie(trie, tokens);
  if (prefixMatch.kind === "tool") {
    return {
      tool: prefixMatch.tool,
      remainingArgs: prefixMatch.remainingArgs,
    };
  }
  const byId = trie.byToolId.get(tokens[0]);
  if (byId) {
    return {
      tool: byId,
      remainingArgs: tokens.slice(1),
    };
  }
  return null;
}
