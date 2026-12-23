"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ACCESS_CONTROL_TIMEOUT_MS = void 0;
exports.fetchMcpAccessControl = fetchMcpAccessControl;
const http_utils_1 = require("../utils/http-utils");
// アクセス制御APIの応答待ちの上限。応答が無い場合に MCP リクエストを待たせ続けないようにする
exports.ACCESS_CONTROL_TIMEOUT_MS = 5000;
/**
 * ライセンスNoに対する MCP のアクセス制御設定（ON/OFF 等）をアクセス制御APIから取得する.
 *
 * 環境変数未設定・通信エラー・タイムアウト・2xx 以外の応答・想定外の応答形式の場合は例外を投げる。
 *
 * @export
 * @param {string} licenseNo ライセンスNo
 * @return {*}  {Promise<McpAccessControlResponse>} アクセス制御設定
 */
async function fetchMcpAccessControl(licenseNo) {
    const accessControlUrl = process.env.ACCESS_CONTROL_API_URL;
    if (!accessControlUrl) {
        throw new Error('Environment variable ACCESS_CONTROL_API_URL is not set.');
    }
    const response = await fetch((0, http_utils_1.trimTrailingSlash)(accessControlUrl), {
        method: 'GET',
        headers: {
            [http_utils_1.LICENSE_NO_HEADER]: licenseNo,
        },
        signal: AbortSignal.timeout(exports.ACCESS_CONTROL_TIMEOUT_MS),
    });
    if (!response.ok) {
        throw new Error(`Failed to fetch MCP access control. status=${response.status}`);
    }
    const body = await response.json();
    if (!isMcpAccessControlResponse(body)) {
        throw new Error('Unexpected MCP access control response format.');
    }
    return body;
}
// 判定に使う licenseNumber と mcpEnabled がそれぞれ string / boolean であることを確認する
// （特に mcpEnabled が "false" のような文字列を truthy として ON 扱いしないため）
// 判定に使わない任意項目は、欠落や形式違いで ON のライセンスまで拒否しないよう検証しない
function isMcpAccessControlResponse(body) {
    return typeof body === 'object'
        && body !== null
        && typeof body.licenseNumber === 'string'
        && typeof body.mcpEnabled === 'boolean';
}
