"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const mcp_access_guard_1 = require("../../mcp-access-control/mcp-access-guard");
function accessControl(mcpEnabled) {
    return {
        licenseNumber: 'license-001',
        mcpEnabled,
        allowedCidrs: [],
        updatedAt: '2026-12-01T00:00:00Z',
        updatedBy: 'admin',
    };
}
(0, node_test_1.describe)('checkMcpEnabled', () => {
    (0, node_test_1.it)('mcpEnabled=true なら許可する', async () => {
        let capturedLicenseNo = '';
        const result = await (0, mcp_access_guard_1.checkMcpEnabled)('license-001', async (licenseNo) => {
            capturedLicenseNo = licenseNo;
            return accessControl(true);
        });
        strict_1.default.deepStrictEqual(result, { allowed: true });
        strict_1.default.strictEqual(capturedLicenseNo, 'license-001');
    });
    (0, node_test_1.it)('mcpEnabled=false なら disabled で拒否する', async (t) => {
        t.mock.method(console, 'error', () => { });
        const result = await (0, mcp_access_guard_1.checkMcpEnabled)('license-001', async () => accessControl(false));
        strict_1.default.deepStrictEqual(result, { allowed: false, reason: 'disabled' });
    });
    (0, node_test_1.it)('要求と異なるライセンスの設定が返った場合は、mcpEnabled=true でも error で拒否する', async (t) => {
        t.mock.method(console, 'error', () => { });
        const result = await (0, mcp_access_guard_1.checkMcpEnabled)('license-001', async () => ({
            ...accessControl(true),
            licenseNumber: 'license-002',
        }));
        strict_1.default.deepStrictEqual(result, { allowed: false, reason: 'error' });
    });
    (0, node_test_1.it)('アクセス制御設定の取得に失敗した場合は error で拒否する（fail-closed）', async (t) => {
        t.mock.method(console, 'error', () => { });
        const result = await (0, mcp_access_guard_1.checkMcpEnabled)('license-001', async () => {
            throw new Error('timeout');
        });
        strict_1.default.deepStrictEqual(result, { allowed: false, reason: 'error' });
    });
});
