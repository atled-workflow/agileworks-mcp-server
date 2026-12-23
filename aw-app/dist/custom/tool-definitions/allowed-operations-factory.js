"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllowedOperations = getAllowedOperations;
const admin_allowed_operations_1 = require("./admin-allowed-operations");
// MCP サーバーの種類ごとの許可オペレーション一覧。
// McpServerKind に種類を追加すると、ここへの追加漏れはコンパイルエラーになる。
const ALLOWED_OPERATIONS_BY_KIND = {
    admin: admin_allowed_operations_1.ALLOWED_OPERATIONS,
    // TODO: 管理者権限不要MCPサーバの許可オペレーション一覧を定義したら差し替える
    user: [],
};
// MCP サーバーの種類に応じて許可された operationId（小文字化済み）のセットを返す
function getAllowedOperations(mcpServerKind) {
    return new Set(ALLOWED_OPERATIONS_BY_KIND[mcpServerKind].map(({ operationId }) => operationId.toLowerCase()));
}
