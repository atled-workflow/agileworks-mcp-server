"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_http_1 = __importDefault(require("node:http"));
const node_net_1 = __importDefault(require("node:net"));
const node_test_1 = require("node:test");
const express_1 = __importDefault(require("express"));
const custom_mcp_instance_1 = require("../../custom-mcp-instance");
// ─────────────────────────────────────────────────────────────
// routes/route.ts（createMcpRouter）のテスト
//
// createMcpRouter は MCP サーバーの種類（管理者権限あり／なし）に依存しない共通 Router で、
// 公開するツール（registerTools）と MCP サーバーのベース URL（mcpServerBaseUrl）を引数で受け取る。
// ここではテスト用の registerTools を渡した Router をテストプロセス内の express で起動し、
// 引数で渡した設定が各エンドポイントに反映されることを検証する。
// （admin/server-http.ts を起動した状態での OAuth・ヘルスチェックの詳細は
//   admin/server-http-oauth.test.ts / admin/health.test.ts で検証している）
//
// 検証対象:
//   - POST /mcp, /:tenantId/mcp: 渡した registerTools のツールだけが公開される
//   - registerTools はリクエストごとに呼ばれる（McpServer をリクエストごとに生成する）
//   - ツールはテナントコンテキスト（systemUrl / accessToken / useOAuth / licenseNo）内で実行される
//   - ツールが AGILEWORKS_AUTH_ERROR を返した場合の HTTP 401 昇格（OAuth 時のみ）
//   - mcpServerBaseUrl が WWW-Authenticate・well-known メタデータに反映される
//   - Router を複数生成した場合、それぞれ独立した設定で動作する
//   - GET /mcp は 405、CORS ヘッダーの付与範囲、OPTIONS プリフライト
// ─────────────────────────────────────────────────────────────
const SYSTEM_URL = 'http://aw.example.test/AgileWorks';
// テスト用ツールの呼び出し記録
let registerToolsCallCount = 0;
// ツール実行時のテナントコンテキストを JSON で返すツールと、AgileWorks 401 を模したツールを登録する
function testRegisterTools(server) {
    registerToolsCallCount++;
    server.tool('test_get_context', 'テナントコンテキストを返すテスト用ツール', async () => ({
        content: [{ type: 'text', text: JSON.stringify(custom_mcp_instance_1.tenantContext.getStore() ?? null) }],
    }));
    server.tool('test_auth_error', 'AgileWorks の 401 を模したテスト用ツール', async () => {
        throw new Error('AGILEWORKS_AUTH_ERROR: Unauthorized');
    });
}
// 別の MCP サーバー（例: 管理者権限不要）を想定した registerTools
function otherRegisterTools(server) {
    server.tool('other_tool', '別の MCP サーバー用のテスト用ツール', async () => ({
        content: [{ type: 'text', text: 'other' }],
    }));
}
async function startRouter(options, basePath = '') {
    const { createMcpRouter } = await Promise.resolve().then(() => __importStar(require('../../routes/route')));
    const port = await getFreePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use('/', createMcpRouter({ ...options, mcpServerBaseUrl: `${baseUrl}${basePath}` }));
    const server = await new Promise((resolve) => {
        const s = app.listen(port, '127.0.0.1', () => resolve(s));
    });
    return { baseUrl, server };
}
function stopServer(running) {
    running?.server.closeAllConnections();
    running?.server.close();
}
function getFreePort() {
    return new Promise((resolve, reject) => {
        const srv = node_net_1.default.createServer();
        srv.once('error', reject);
        srv.listen(0, '127.0.0.1', () => {
            const address = srv.address();
            srv.close(() => resolve(address.port));
        });
    });
}
// ─── リクエストヘルパー ──────────────────────────────────────
function jsonRpc(method, params, id = 1) {
    return { jsonrpc: '2.0', id, method, ...(params ? { params } : {}) };
}
function postMcp(baseUrl, body, options = {}) {
    const path = options.tenantId ? `/${encodeURIComponent(options.tenantId)}/mcp` : '/mcp';
    return fetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...options.headers },
        body: JSON.stringify(body),
    });
}
async function listToolNames(baseUrl, headers) {
    const res = await postMcp(baseUrl, jsonRpc('tools/list'), { headers });
    strict_1.default.strictEqual(res.status, 200);
    const body = await res.json();
    return body.result.tools.map((tool) => tool.name).sort();
}
async function callContextTool(baseUrl, options) {
    const res = await postMcp(baseUrl, jsonRpc('tools/call', { name: 'test_get_context', arguments: {} }), options);
    strict_1.default.strictEqual(res.status, 200);
    const body = await res.json();
    strict_1.default.notStrictEqual(body.result.isError, true, JSON.stringify(body));
    return JSON.parse(body.result.content[0].text);
}
// ─────────────────────────────────────────────────────────────
// テスト
// ─────────────────────────────────────────────────────────────
(0, node_test_1.describe)('createMcpRouter', () => {
    let running;
    const originalEnv = { IS_CLOUD: process.env.IS_CLOUD, SYSTEM_URL: process.env.SYSTEM_URL };
    (0, node_test_1.before)(async () => {
        // route.ts は import 時に IS_CLOUD を読むため、import より前にオンプレモードに固定する。
        // 空文字を明示することで dotenv（.env）による上書きも防ぐ
        process.env.IS_CLOUD = 'false';
        process.env.SYSTEM_URL = '';
        running = await startRouter({ registerTools: testRegisterTools });
    });
    (0, node_test_1.after)(() => {
        stopServer(running);
        for (const [key, value] of Object.entries(originalEnv)) {
            if (value === undefined) {
                delete process.env[key];
            }
            else {
                process.env[key] = value;
            }
        }
    });
    (0, node_test_1.beforeEach)(() => {
        registerToolsCallCount = 0;
    });
    (0, node_test_1.describe)('registerTools の切り替え', () => {
        (0, node_test_1.it)('tools/list は渡した registerTools で登録したツールだけを返す', async () => {
            const names = await listToolNames(running.baseUrl, { 'x-system-url': SYSTEM_URL, 'x-access-token': 'token' });
            strict_1.default.deepStrictEqual(names, ['test_auth_error', 'test_get_context']);
        });
        (0, node_test_1.it)('registerTools はリクエストごとに呼ばれる（McpServer をリクエストごとに生成する）', async () => {
            const headers = { 'x-system-url': SYSTEM_URL, 'x-access-token': 'token' };
            await listToolNames(running.baseUrl, headers);
            await listToolNames(running.baseUrl, headers);
            strict_1.default.strictEqual(registerToolsCallCount, 2);
        });
        (0, node_test_1.it)('システム URL を解決できずエラーになった場合は registerTools を呼ばない', async () => {
            const res = await postMcp(running.baseUrl, jsonRpc('tools/list'), { headers: { 'x-access-token': 'token' } });
            strict_1.default.strictEqual(res.status, 400);
            strict_1.default.strictEqual(registerToolsCallCount, 0);
        });
        (0, node_test_1.it)('OAuth のトークンが無く 401 になった場合は registerTools を呼ばない', async () => {
            const res = await postMcp(running.baseUrl, jsonRpc('tools/list'), { headers: { 'x-system-url': SYSTEM_URL } });
            strict_1.default.strictEqual(res.status, 401);
            strict_1.default.strictEqual(registerToolsCallCount, 0);
        });
        (0, node_test_1.it)('別の registerTools を渡した Router は、それぞれのツールだけを公開する', async () => {
            const other = await startRouter({ registerTools: otherRegisterTools });
            try {
                const headers = { 'x-system-url': SYSTEM_URL, 'x-access-token': 'token' };
                strict_1.default.deepStrictEqual(await listToolNames(other.baseUrl, headers), ['other_tool']);
                strict_1.default.deepStrictEqual(await listToolNames(running.baseUrl, headers), ['test_auth_error', 'test_get_context']);
            }
            finally {
                stopServer(other);
            }
        });
    });
    (0, node_test_1.describe)('ツール実行時のテナントコンテキスト', () => {
        (0, node_test_1.it)('x-access-token: そのトークンを使い useOAuth=false で実行する', async () => {
            const context = await callContextTool(running.baseUrl, {
                headers: { 'x-system-url': SYSTEM_URL, 'x-access-token': 'static-token' },
            });
            // licenseNo は未指定（undefined）のため JSON に含まれない
            strict_1.default.deepStrictEqual(context, { systemUrl: SYSTEM_URL, accessToken: 'static-token', useOAuth: false });
        });
        (0, node_test_1.it)('Authorization: Bearer: Bearer を除いたトークンを使い useOAuth=true で実行する', async () => {
            const context = await callContextTool(running.baseUrl, {
                headers: { 'x-system-url': SYSTEM_URL, Authorization: 'Bearer oauth-token' },
            });
            strict_1.default.deepStrictEqual(context, { systemUrl: SYSTEM_URL, accessToken: 'oauth-token', useOAuth: true });
        });
        (0, node_test_1.it)('x-access-token と Authorization の両方がある場合は x-access-token を優先する', async () => {
            const context = await callContextTool(running.baseUrl, {
                headers: { 'x-system-url': SYSTEM_URL, 'x-access-token': 'static-token', Authorization: 'Bearer oauth-token' },
            });
            strict_1.default.strictEqual(context.accessToken, 'static-token');
            strict_1.default.strictEqual(context.useOAuth, false);
        });
        (0, node_test_1.it)('/:tenantId/mcp: パスパラメーターのシステム URL（末尾スラッシュ除去）を使い、licenseNo にも同じ値が入る', async () => {
            const context = await callContextTool(running.baseUrl, {
                tenantId: `${SYSTEM_URL}/`,
                headers: { 'x-access-token': 'static-token' },
            });
            strict_1.default.strictEqual(context.systemUrl, SYSTEM_URL);
            // オンプレ版でも licenseNo はヘッダー → パスパラメーターの順で取得する（現行実装の挙動）
            strict_1.default.strictEqual(context.licenseNo, `${SYSTEM_URL}/`);
        });
    });
    (0, node_test_1.describe)('ツールの AGILEWORKS_AUTH_ERROR → HTTP 401 昇格', () => {
        const authErrorCall = jsonRpc('tools/call', { name: 'test_auth_error', arguments: {} });
        (0, node_test_1.it)('OAuth 時: HTTP 401 と、mcpServerBaseUrl を使った WWW-Authenticate を返す', async () => {
            const res = await postMcp(running.baseUrl, authErrorCall, {
                headers: { 'x-system-url': SYSTEM_URL, Authorization: 'Bearer expired-token' },
            });
            strict_1.default.strictEqual(res.status, 401);
            const header = res.headers.get('www-authenticate') ?? '';
            strict_1.default.ok(header.startsWith(`Bearer realm="${running.baseUrl}"`), header);
            strict_1.default.ok(header.includes(`resource_metadata="${running.baseUrl}/.well-known/oauth-protected-resource?`), header);
        });
        (0, node_test_1.it)('x-access-token 時: 昇格せず isError の 200 を返す', async () => {
            const res = await postMcp(running.baseUrl, authErrorCall, {
                headers: { 'x-system-url': SYSTEM_URL, 'x-access-token': 'static-token' },
            });
            strict_1.default.strictEqual(res.status, 200);
            const body = await res.json();
            strict_1.default.strictEqual(body.result.isError, true);
            strict_1.default.ok(body.result.content[0].text.includes('AGILEWORKS_AUTH_ERROR'));
        });
    });
    (0, node_test_1.describe)('mcpServerBaseUrl の反映', () => {
        (0, node_test_1.it)('トークンなしの 401: realm と resource_metadata に mcpServerBaseUrl を使う', async () => {
            const res = await postMcp(running.baseUrl, jsonRpc('tools/list'), { headers: { 'x-system-url': SYSTEM_URL } });
            strict_1.default.strictEqual(res.status, 401);
            const header = res.headers.get('www-authenticate') ?? '';
            const match = header.match(/resource_metadata="([^"]+)"/);
            strict_1.default.ok(match, header);
            const metaUrl = new URL(match[1]);
            strict_1.default.strictEqual(metaUrl.origin, running.baseUrl);
            strict_1.default.strictEqual(metaUrl.pathname, '/.well-known/oauth-protected-resource');
            strict_1.default.strictEqual(metaUrl.searchParams.get('x-system-url'), SYSTEM_URL);
        });
        (0, node_test_1.it)('oauth-protected-resource: resource・authorization_servers に mcpServerBaseUrl を使う', async () => {
            const res = await fetch(`${running.baseUrl}/.well-known/oauth-protected-resource`, {
                headers: { 'x-system-url': SYSTEM_URL },
            });
            strict_1.default.strictEqual(res.status, 200);
            strict_1.default.deepStrictEqual(await res.json(), {
                resource: `${running.baseUrl}/mcp`,
                authorization_servers: [`${running.baseUrl}/as/${Buffer.from(SYSTEM_URL).toString('base64url')}`],
            });
        });
        (0, node_test_1.it)('oauth-authorization-server: issuer に mcpServerBaseUrl を使う', async () => {
            const b64 = Buffer.from(SYSTEM_URL).toString('base64url');
            const res = await fetch(`${running.baseUrl}/.well-known/oauth-authorization-server/as/${b64}`);
            strict_1.default.strictEqual(res.status, 200);
            const body = await res.json();
            strict_1.default.strictEqual(body.issuer, `${running.baseUrl}/as/${b64}`);
            strict_1.default.strictEqual(body.authorization_endpoint, `${SYSTEM_URL}/oauth/authorize`);
        });
        (0, node_test_1.it)('Router ごとに異なる mcpServerBaseUrl を使う（リバースプロキシ配下のパス付き URL）', async () => {
            const other = await startRouter({ registerTools: otherRegisterTools }, '/user');
            try {
                const res = await fetch(`${other.baseUrl}/.well-known/oauth-protected-resource`, {
                    headers: { 'x-system-url': SYSTEM_URL },
                });
                const body = await res.json();
                strict_1.default.strictEqual(body.resource, `${other.baseUrl}/user/mcp`);
                strict_1.default.deepStrictEqual(body.authorization_servers, [
                    `${other.baseUrl}/user/as/${Buffer.from(SYSTEM_URL).toString('base64url')}`,
                ]);
            }
            finally {
                stopServer(other);
            }
        });
    });
    (0, node_test_1.describe)('GET /mcp', () => {
        (0, node_test_1.it)('GET /mcp → 405 と Allow: POST', async () => {
            const res = await fetch(`${running.baseUrl}/mcp`);
            strict_1.default.strictEqual(res.status, 405);
            strict_1.default.strictEqual(res.headers.get('allow'), 'POST');
        });
        (0, node_test_1.it)('GET /:tenantId/mcp → 405 と Allow: POST', async () => {
            const res = await fetch(`${running.baseUrl}/tenant/mcp`);
            strict_1.default.strictEqual(res.status, 405);
            strict_1.default.strictEqual(res.headers.get('allow'), 'POST');
        });
    });
    (0, node_test_1.describe)('CORS', () => {
        (0, node_test_1.it)('OPTIONS /mcp → 204 と CORS ヘッダー（要求ヘッダーをそのまま許可する）', async () => {
            const res = await fetch(`${running.baseUrl}/mcp`, {
                method: 'OPTIONS',
                headers: { 'Access-Control-Request-Headers': 'x-system-url, authorization' },
            });
            strict_1.default.strictEqual(res.status, 204);
            strict_1.default.strictEqual(res.headers.get('access-control-allow-origin'), process.env.CORS_ALLOW_ORIGIN ?? '*');
            strict_1.default.strictEqual(res.headers.get('access-control-allow-methods'), 'GET, POST, DELETE, OPTIONS');
            strict_1.default.strictEqual(res.headers.get('access-control-allow-headers'), 'x-system-url, authorization');
            strict_1.default.strictEqual(res.headers.get('access-control-expose-headers'), 'WWW-Authenticate, Mcp-Session-Id');
        });
        (0, node_test_1.it)('OPTIONS /:tenantId/mcp → 204（要求ヘッダーが無い場合は既定の許可ヘッダー）', async () => {
            const res = await fetch(`${running.baseUrl}/tenant/mcp`, { method: 'OPTIONS' });
            strict_1.default.strictEqual(res.status, 204);
            strict_1.default.strictEqual(res.headers.get('access-control-allow-headers'), 'Content-Type, Authorization, Mcp-Session-Id, Mcp-Protocol-Version');
        });
        (0, node_test_1.it)('/.well-known/ 配下の GET にも CORS ヘッダーを付与する', async () => {
            const res = await fetch(`${running.baseUrl}/.well-known/oauth-protected-resource`);
            strict_1.default.ok(res.headers.get('access-control-allow-origin'));
            strict_1.default.strictEqual(res.headers.get('access-control-expose-headers'), 'WWW-Authenticate, Mcp-Session-Id');
        });
        (0, node_test_1.it)('/health には CORS ヘッダーを付与しない', async () => {
            const res = await fetch(`${running.baseUrl}/health`);
            strict_1.default.strictEqual(res.status, 200);
            strict_1.default.strictEqual(res.headers.get('access-control-allow-origin'), null);
        });
    });
    (0, node_test_1.describe)('MCP 利用可否（ON/OFF）の判定', () => {
        (0, node_test_1.it)('オンプレ版ではアクセス制御APIを呼ばない', async () => {
            // ACCESS_CONTROL_API_URL を設定しても、オンプレ版では問い合わせが来ないことを確認する
            let accessControlRequestCount = 0;
            const accessControlApi = node_http_1.default.createServer((_req, res) => {
                accessControlRequestCount++;
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ mcpEnabled: false }));
            });
            await new Promise((resolve) => accessControlApi.listen(0, '127.0.0.1', resolve));
            const originalUrl = process.env.ACCESS_CONTROL_API_URL;
            process.env.ACCESS_CONTROL_API_URL = `http://127.0.0.1:${accessControlApi.address().port}`;
            try {
                const names = await listToolNames(running.baseUrl, { 'x-system-url': SYSTEM_URL, 'x-access-token': 'token' });
                strict_1.default.deepStrictEqual(names, ['test_auth_error', 'test_get_context']);
                strict_1.default.strictEqual(accessControlRequestCount, 0);
            }
            finally {
                if (originalUrl === undefined) {
                    delete process.env.ACCESS_CONTROL_API_URL;
                }
                else {
                    process.env.ACCESS_CONTROL_API_URL = originalUrl;
                }
                accessControlApi.closeAllConnections();
                accessControlApi.close();
            }
        });
    });
    (0, node_test_1.describe)('GET /health', () => {
        (0, node_test_1.it)('オンプレ版は 200 と status OK・package.json の version を返す', async () => {
            const { version } = await Promise.resolve().then(() => __importStar(require('../../../../package.json')));
            const res = await fetch(`${running.baseUrl}/health`);
            strict_1.default.strictEqual(res.status, 200);
            strict_1.default.deepStrictEqual(await res.json(), { status: 'OK', version });
        });
    });
});
