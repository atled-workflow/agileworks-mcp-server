"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clearMcpAccessControlCache = clearMcpAccessControlCache;
exports.checkMcpEnabled = checkMcpEnabled;
const log_utils_1 = require("../log/log-utils");
const mcp_access_control_cache_1 = require("./mcp-access-control-cache");
const mcp_access_control_client_1 = require("./mcp-access-control-client");
// 1 回の接続で POST /mcp と OAuth のディスカバリーが続けて判定するため、取得結果を短時間使い回す
const cachedMcpAccessControl = (0, mcp_access_control_cache_1.createCachedFetcher)(mcp_access_control_client_1.fetchMcpAccessControl);
/**
 * アクセス制御設定のキャッシュを空にする（テストで、ケースごとにアクセス制御APIを呼ばせるため）.
 *
 * @export
 */
function clearMcpAccessControlCache() {
    cachedMcpAccessControl.clear();
}
/**
 * ライセンスNoに対して MCP の利用が許可されているかを判定する.
 *
 * mcpEnabled が true の場合だけ許可する。アクセス制御APIの取得に失敗した場合は
 * 判定できないため、安全側に倒して拒否する（fail-closed）。
 *
 * @export
 * @param {string} licenseNo ライセンスNo
 * @param {McpAccessControlFetcher} [fetcher=キャッシュ付きの fetchMcpAccessControl] アクセス制御設定の取得関数
 * @return {*}  {Promise<McpAccessCheckResult>} 判定結果
 */
async function checkMcpEnabled(licenseNo, fetcher = cachedMcpAccessControl.fetch) {
    let accessControl;
    try {
        accessControl = await fetcher(licenseNo);
    }
    catch (error) {
        console.error(`[MCP][${(0, log_utils_1.getLogIsoTimestamp)()}] Failed to fetch MCP access control for license_no="${licenseNo}"`, error);
        return { allowed: false, reason: 'error' };
    }
    if (accessControl.licenseNumber !== licenseNo) {
        console.error(`[MCP][${(0, log_utils_1.getLogIsoTimestamp)()}] MCP access control response license mismatch: requested license_no="${licenseNo}", returned licenseNumber="${accessControl.licenseNumber}"`);
        return { allowed: false, reason: 'error' };
    }
    if (accessControl.mcpEnabled !== true) {
        console.error(`[MCP][${(0, log_utils_1.getLogIsoTimestamp)()}] MCP is not enabled for license_no="${licenseNo}"`);
        return { allowed: false, reason: 'disabled' };
    }
    return { allowed: true };
}
