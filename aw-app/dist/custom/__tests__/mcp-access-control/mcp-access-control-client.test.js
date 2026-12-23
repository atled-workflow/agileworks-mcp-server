"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const mcp_access_control_client_1 = require("../../mcp-access-control/mcp-access-control-client");
const ACCESS_CONTROL_URL = 'https://example.com/access-control';
function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}
const ENABLED_BODY = {
    licenseNumber: 'license-001',
    mcpEnabled: true,
    allowedCidrs: [],
    updatedAt: '2026-12-01T00:00:00Z',
    updatedBy: 'admin',
};
(0, node_test_1.describe)('fetchMcpAccessControl', () => {
    const originalUrl = process.env.ACCESS_CONTROL_API_URL;
    (0, node_test_1.beforeEach)(() => {
        process.env.ACCESS_CONTROL_API_URL = ACCESS_CONTROL_URL;
    });
    (0, node_test_1.afterEach)(() => {
        if (originalUrl === undefined) {
            delete process.env.ACCESS_CONTROL_API_URL;
        }
        else {
            process.env.ACCESS_CONTROL_API_URL = originalUrl;
        }
    });
    (0, node_test_1.it)('ACCESS_CONTROL_API_URL が未設定の場合エラーを投げる', async () => {
        delete process.env.ACCESS_CONTROL_API_URL;
        await strict_1.default.rejects(() => (0, mcp_access_control_client_1.fetchMcpAccessControl)('license-001'), /Environment variable ACCESS_CONTROL_API_URL is not set\./);
    });
    (0, node_test_1.it)('成功時: 末尾スラッシュを除いた URL に license-no ヘッダーとタイムアウトを付けて GET し、応答を返す', async (t) => {
        process.env.ACCESS_CONTROL_API_URL = `${ACCESS_CONTROL_URL}/`;
        let capturedUrl = '';
        let capturedInit;
        t.mock.method(globalThis, 'fetch', async (url, init) => {
            capturedUrl = url;
            capturedInit = init;
            return jsonResponse(ENABLED_BODY);
        });
        const result = await (0, mcp_access_control_client_1.fetchMcpAccessControl)('license-001');
        strict_1.default.strictEqual(capturedUrl, ACCESS_CONTROL_URL);
        strict_1.default.strictEqual(capturedInit?.method, 'GET');
        strict_1.default.deepStrictEqual(capturedInit?.headers, { 'license-no': 'license-001' });
        strict_1.default.ok(capturedInit?.signal instanceof AbortSignal);
        strict_1.default.deepStrictEqual(result, ENABLED_BODY);
    });
    (0, node_test_1.it)('判定に使わない任意項目が欠けていても、licenseNumber と mcpEnabled があれば応答を返す', async (t) => {
        // 使っていない項目の欠落で ON のライセンスまで拒否しないことを確認する
        const minimalBody = { licenseNumber: 'license-001', mcpEnabled: true };
        t.mock.method(globalThis, 'fetch', async () => jsonResponse(minimalBody));
        const result = await (0, mcp_access_control_client_1.fetchMcpAccessControl)('license-001');
        strict_1.default.deepStrictEqual(result, minimalBody);
    });
    (0, node_test_1.it)('licenseNumber が無い応答はエラーを投げる', async (t) => {
        t.mock.method(globalThis, 'fetch', async () => jsonResponse({ mcpEnabled: true }));
        await strict_1.default.rejects(() => (0, mcp_access_control_client_1.fetchMcpAccessControl)('license-001'), /Unexpected MCP access control response format\./);
    });
    (0, node_test_1.it)('2xx 以外の応答はエラーを投げる', async (t) => {
        t.mock.method(globalThis, 'fetch', async () => jsonResponse({ message: 'not found' }, 404));
        await strict_1.default.rejects(() => (0, mcp_access_control_client_1.fetchMcpAccessControl)('license-001'), /status=404/);
    });
    (0, node_test_1.it)('JSON でない応答はエラーを投げる', async (t) => {
        t.mock.method(globalThis, 'fetch', async () => new Response('<html>Bad Gateway</html>', { status: 200 }));
        await strict_1.default.rejects(() => (0, mcp_access_control_client_1.fetchMcpAccessControl)('license-001'));
    });
    (0, node_test_1.it)('mcpEnabled が boolean でない（文字列 "false" 等）応答はエラーを投げる', async (t) => {
        t.mock.method(globalThis, 'fetch', async () => jsonResponse({ ...ENABLED_BODY, mcpEnabled: 'false' }));
        await strict_1.default.rejects(() => (0, mcp_access_control_client_1.fetchMcpAccessControl)('license-001'), /Unexpected MCP access control response format\./);
    });
    (0, node_test_1.it)(`ACCESS_CONTROL_TIMEOUT_MS（${mcp_access_control_client_1.ACCESS_CONTROL_TIMEOUT_MS}ms）のタイムアウトを設定し、タイムアウト時はエラーを投げる`, async (t) => {
        // 実時間を待たないよう、AbortSignal.timeout を「すでにタイムアウトした signal」を返すモックに差し替える
        let capturedTimeoutMs;
        t.mock.method(AbortSignal, 'timeout', (ms) => {
            capturedTimeoutMs = ms;
            return AbortSignal.abort(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));
        });
        // signal が中断されていれば、実際の fetch と同じく signal.reason で失敗する
        t.mock.method(globalThis, 'fetch', async (_url, init) => {
            if (init?.signal?.aborted) {
                throw init.signal.reason;
            }
            return jsonResponse(ENABLED_BODY);
        });
        await strict_1.default.rejects(() => (0, mcp_access_control_client_1.fetchMcpAccessControl)('license-001'), { name: 'TimeoutError' });
        strict_1.default.strictEqual(capturedTimeoutMs, mcp_access_control_client_1.ACCESS_CONTROL_TIMEOUT_MS);
    });
    (0, node_test_1.it)('通信エラーはそのままエラーを投げる', async (t) => {
        t.mock.method(globalThis, 'fetch', async () => {
            throw new TypeError('fetch failed');
        });
        await strict_1.default.rejects(() => (0, mcp_access_control_client_1.fetchMcpAccessControl)('license-001'), /fetch failed/);
    });
});
