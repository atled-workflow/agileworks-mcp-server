"use strict";
/**
 * AgileWorks MCP HTTP Server (Multi-tenant)
 *
 * クライアント（mcp-remote）から送信されるヘッダー／パスパラメーターでテナントを識別します。
 * 接続 URL は `{MCP_SERVER_BASE_URL}/{license_no または x-system-url}/mcp` の形式（ヘッダーでの指定も可）。
 *
 * システム URL の解決（IS_CLOUD 環境変数で切り替え）:
 *   IS_CLOUD=true  : license_no 必須。DynamoDB（customer_license）から URL を取得
 *   IS_CLOUD=false : x-system-url 必須
 *
 * 認証（両モード共通）:
 *   x-access-token あり: そのトークンを使用（OAuth は実施しない）
 *   x-access-token なし: OAuth フローで認証する
 *     client_id は AgileWorks に事前登録したものをクライアント側で設定する
 *     （カスタムコネクタはコネクタ設定、mcp-remote は --static-oauth-client-info）。
 *     DCR（動的クライアント登録）には対応しない。
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const log_utils_1 = require("../../custom/log/log-utils");
const register_tools_1 = require("../../generated/admin/register-tools");
const route_1 = require("../routes/route");
const PORT = parseInt(process.env.MCP_PORT ?? '8002', 10);
const MCP_SERVER_BASE_URL = process.env.MCP_SERVER_BASE_URL ?? `http://localhost:${PORT}`;
// ─── Express HTTP サーバー ────────────────────────────────────────────────────
const app = (0, express_1.default)();
app.use(express_1.default.json());
// 管理者権限ありのツール（generated/admin）を公開する
app.use('/', (0, route_1.createMcpRouter)({ registerTools: register_tools_1.registerTools, mcpServerBaseUrl: MCP_SERVER_BASE_URL }));
app.listen(PORT, () => {
    console.error(`[MCP][${(0, log_utils_1.getLogIsoTimestamp)()}] AgileWorks AdminMCP HTTP server listening on port ${PORT}`);
});
