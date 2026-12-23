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
const types_js_1 = require("@modelcontextprotocol/sdk/types.js");
const express_1 = __importDefault(require("express"));
// ─────────────────────────────────────────────────────────────
// routes/route.ts（createMcpRouter）の MCP 利用可否（ON/OFF）判定のテスト（クラウド版）
//
// route.ts は import 時に IS_CLOUD を、dynamodb-client.ts は import 時に DYNAMODB_ENDPOINT を読むため、
// 環境変数を設定してから動的 import する（node:test はテストファイルごとに別プロセスで実行される）。
// DynamoDB（customer_license）とアクセス制御APIは、テストプロセス内のモック HTTP サーバーで代替する。
// Router の呼び出しに fetch を使うため、fetch 自体はモックしない。
//
// 検証対象:
//   - mcpEnabled=true: 通常どおり処理する（アクセス制御APIへ license-no ヘッダー付きで問い合わせる）
//   - mcpEnabled=false: JSON-RPC 形式の 403。OAuth の 401 より先に判定し、McpServer も生成しない
//   - アクセス制御APIの障害・想定外の応答・環境変数未設定: JSON-RPC 形式の 500（fail-closed）
//   - license_no なし・未登録の license_no: 400 で、アクセス制御APIは呼ばない
//   - OAuth のディスカバリー（/.well-known/oauth-protected-resource/:tenantId/mcp）: 利用できないライセンスには
//     authorization_servers を空で返し、OAuth（ログイン画面）を始めさせない
//   - 1 回の接続（POST /mcp → ディスカバリー）では、アクセス制御APIを 1 回しか呼ばない（キャッシュ）
// ─────────────────────────────────────────────────────────────
const SYSTEM_URL = 'http://aw.example.test/AgileWorks';
const LICENSE_ENABLED = 'license-enabled';
const LICENSE_DISABLED = 'license-disabled';
const LICENSE_SERVER_ERROR = 'license-server-error';
const LICENSE_INVALID_BODY = 'license-invalid-body';
const LICENSE_UNKNOWN = 'license-unknown';
// customer_license に登録済みのライセンス（未登録は LICENSE_UNKNOWN のみ）
const REGISTERED_LICENSES = [LICENSE_ENABLED, LICENSE_DISABLED, LICENSE_SERVER_ERROR, LICENSE_INVALID_BODY];
const STATIC_TOKEN_HEADERS = { 'x-access-token': 'token' };
let registerToolsCallCount = 0;
function testRegisterTools(server) {
    registerToolsCallCount++;
    server.tool('test_tool', 'テスト用ツール', async () => ({ content: [{ type: 'text', text: 'ok' }] }));
}
function listen(handler) {
    return new Promise((resolve) => {
        const server = node_http_1.default.createServer(handler);
        server.listen(0, '127.0.0.1', () => {
            const address = server.address();
            resolve({ server, url: `http://127.0.0.1:${address.port}` });
        });
    });
}
function readBody(req) {
    return new Promise((resolve) => {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    });
}
// customer_license への GetItem に応答するモック DynamoDB（登録済みライセンスは SYSTEM_URL を返す）
function startMockDynamoDb() {
    return listen(async (req, res) => {
        const body = JSON.parse((await readBody(req)) || '{}');
        const licenseNo = body?.Key?.license_no?.S;
        const item = licenseNo && REGISTERED_LICENSES.includes(licenseNo) ? { Item: { url: { S: SYSTEM_URL } } } : {};
        res.writeHead(200, { 'Content-Type': 'application/x-amz-json-1.0' });
        res.end(JSON.stringify(item));
    });
}
// license-no ヘッダーの値に応じて応答を変えるモックのアクセス制御API
function startMockAccessControlApi(receivedLicenseNos) {
    return listen((req, res) => {
        const licenseNo = String(req.headers['license-no'] ?? '');
        receivedLicenseNos.push(licenseNo);
        const json = (status, body) => {
            res.writeHead(status, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(body));
        };
        switch (licenseNo) {
            case LICENSE_ENABLED:
                json(200, { licenseNumber: licenseNo, mcpEnabled: true, allowedCidrs: [], updatedAt: '', updatedBy: '' });
                return;
            case LICENSE_DISABLED:
                json(200, { licenseNumber: licenseNo, mcpEnabled: false, allowedCidrs: [], updatedAt: '', updatedBy: '' });
                return;
            case LICENSE_INVALID_BODY:
                // 文字列の "false" を ON 扱いしないこと
                json(200, { licenseNumber: licenseNo, mcpEnabled: 'false', allowedCidrs: [], updatedAt: '', updatedBy: '' });
                return;
            default:
                json(500, { message: 'internal error' });
        }
    });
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
const TOOLS_LIST = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
function postMcp(baseUrl, options = {}) {
    const path = options.tenantId ? `/${encodeURIComponent(options.tenantId)}/mcp` : '/mcp';
    return fetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...options.headers },
        body: JSON.stringify(TOOLS_LIST),
    });
}
async function assertJsonRpcError(res, status, code, message) {
    strict_1.default.strictEqual(res.status, status);
    strict_1.default.deepStrictEqual(await res.json(), { jsonrpc: '2.0', error: { code, message }, id: null });
}
// ─────────────────────────────────────────────────────────────
// テスト
// ─────────────────────────────────────────────────────────────
(0, node_test_1.describe)('createMcpRouter: MCP 利用可否（ON/OFF）の判定（IS_CLOUD=true）', () => {
    const receivedLicenseNos = [];
    const envKeys = ['IS_CLOUD', 'DYNAMODB_ENDPOINT', 'ACCESS_CONTROL_API_URL', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION'];
    const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
    let mockDynamoDb;
    let mockAccessControlApi;
    let router;
    let baseUrl;
    let clearMcpAccessControlCache;
    (0, node_test_1.before)(async () => {
        mockDynamoDb = await startMockDynamoDb();
        mockAccessControlApi = await startMockAccessControlApi(receivedLicenseNos);
        // route.ts / dynamodb-client.ts の import より前に設定する（dotenv は既存の値を上書きしない）
        process.env.IS_CLOUD = 'true';
        process.env.DYNAMODB_ENDPOINT = mockDynamoDb.url;
        process.env.ACCESS_CONTROL_API_URL = mockAccessControlApi.url;
        process.env.AWS_ACCESS_KEY_ID = 'dummy';
        process.env.AWS_SECRET_ACCESS_KEY = 'dummy';
        process.env.AWS_REGION = 'ap-northeast-1';
        const { createMcpRouter } = await Promise.resolve().then(() => __importStar(require('../../routes/route')));
        ({ clearMcpAccessControlCache } = await Promise.resolve().then(() => __importStar(require('../../mcp-access-control/mcp-access-guard'))));
        const port = await getFreePort();
        baseUrl = `http://127.0.0.1:${port}`;
        const app = (0, express_1.default)();
        app.use(express_1.default.json());
        app.use('/', createMcpRouter({ registerTools: testRegisterTools, mcpServerBaseUrl: baseUrl }));
        router = await new Promise((resolve) => {
            const s = app.listen(port, '127.0.0.1', () => resolve(s));
        });
    });
    (0, node_test_1.after)(() => {
        for (const server of [router, mockDynamoDb.server, mockAccessControlApi.server]) {
            server.closeAllConnections();
            server.close();
        }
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
        receivedLicenseNos.length = 0;
        process.env.ACCESS_CONTROL_API_URL = mockAccessControlApi.url;
        // ケースごとにアクセス制御APIを呼ばせ、前のケースの取得結果を使い回さない
        clearMcpAccessControlCache();
    });
    (0, node_test_1.describe)('mcpEnabled=true', () => {
        (0, node_test_1.it)('/:tenantId/mcp: アクセス制御APIへ license-no ヘッダーで問い合わせ、通常どおり処理する', async () => {
            const res = await postMcp(baseUrl, { tenantId: LICENSE_ENABLED, headers: STATIC_TOKEN_HEADERS });
            strict_1.default.strictEqual(res.status, 200);
            const body = await res.json();
            strict_1.default.deepStrictEqual(body.result.tools.map((tool) => tool.name), ['test_tool']);
            strict_1.default.deepStrictEqual(receivedLicenseNos, [LICENSE_ENABLED]);
            strict_1.default.strictEqual(registerToolsCallCount, 1);
        });
        (0, node_test_1.it)('license_no ヘッダーで指定した場合も同様に判定する', async () => {
            const res = await postMcp(baseUrl, { headers: { ...STATIC_TOKEN_HEADERS, license_no: LICENSE_ENABLED } });
            strict_1.default.strictEqual(res.status, 200);
            strict_1.default.deepStrictEqual(receivedLicenseNos, [LICENSE_ENABLED]);
        });
        (0, node_test_1.it)('トークンなしの場合は、判定を通過した後に OAuth の 401 を返す', async () => {
            const res = await postMcp(baseUrl, { tenantId: LICENSE_ENABLED });
            strict_1.default.strictEqual(res.status, 401);
            strict_1.default.ok(res.headers.get('www-authenticate'));
            strict_1.default.deepStrictEqual(receivedLicenseNos, [LICENSE_ENABLED]);
        });
    });
    (0, node_test_1.describe)('mcpEnabled=false', () => {
        (0, node_test_1.it)('JSON-RPC 形式の 403 を返し、McpServer を生成しない', async () => {
            const res = await postMcp(baseUrl, { tenantId: LICENSE_DISABLED, headers: STATIC_TOKEN_HEADERS });
            await assertJsonRpcError(res, 403, types_js_1.ErrorCode.InvalidRequest, 'MCP is not enabled for this license');
            strict_1.default.strictEqual(registerToolsCallCount, 0);
        });
        (0, node_test_1.it)('トークンなしでも OAuth の 401 ではなく 403 を返す（OAuth フローを始めさせない）', async () => {
            const res = await postMcp(baseUrl, { tenantId: LICENSE_DISABLED });
            await assertJsonRpcError(res, 403, types_js_1.ErrorCode.InvalidRequest, 'MCP is not enabled for this license');
            strict_1.default.strictEqual(res.headers.get('www-authenticate'), null);
        });
    });
    (0, node_test_1.describe)('判定できない場合は拒否する（fail-closed）', () => {
        (0, node_test_1.it)('アクセス制御APIが 2xx 以外を返した場合は 500 を返す', async () => {
            const res = await postMcp(baseUrl, { tenantId: LICENSE_SERVER_ERROR, headers: STATIC_TOKEN_HEADERS });
            await assertJsonRpcError(res, 500, types_js_1.ErrorCode.InternalError, 'Internal server error');
            strict_1.default.strictEqual(registerToolsCallCount, 0);
        });
        (0, node_test_1.it)('mcpEnabled が boolean でない（"false"）場合は 500 を返す', async () => {
            const res = await postMcp(baseUrl, { tenantId: LICENSE_INVALID_BODY, headers: STATIC_TOKEN_HEADERS });
            await assertJsonRpcError(res, 500, types_js_1.ErrorCode.InternalError, 'Internal server error');
            strict_1.default.strictEqual(registerToolsCallCount, 0);
        });
        (0, node_test_1.it)('アクセス制御APIに接続できない場合は 500 を返す', async () => {
            process.env.ACCESS_CONTROL_API_URL = `http://127.0.0.1:${await getFreePort()}`;
            const res = await postMcp(baseUrl, { tenantId: LICENSE_ENABLED, headers: STATIC_TOKEN_HEADERS });
            await assertJsonRpcError(res, 500, types_js_1.ErrorCode.InternalError, 'Internal server error');
            strict_1.default.strictEqual(registerToolsCallCount, 0);
        });
        (0, node_test_1.it)('ACCESS_CONTROL_API_URL が未設定の場合は 500 を返す', async () => {
            delete process.env.ACCESS_CONTROL_API_URL;
            const res = await postMcp(baseUrl, { tenantId: LICENSE_ENABLED, headers: STATIC_TOKEN_HEADERS });
            await assertJsonRpcError(res, 500, types_js_1.ErrorCode.InternalError, 'Internal server error');
            strict_1.default.strictEqual(registerToolsCallCount, 0);
        });
    });
    (0, node_test_1.describe)('license_no の確認（アクセス制御APIより前に行う）', () => {
        (0, node_test_1.it)('license_no が無い場合は 400 を返し、アクセス制御APIを呼ばない', async () => {
            const res = await postMcp(baseUrl, { headers: STATIC_TOKEN_HEADERS });
            await assertJsonRpcError(res, 400, types_js_1.ErrorCode.InvalidRequest, 'license_no is required');
            strict_1.default.deepStrictEqual(receivedLicenseNos, []);
        });
        (0, node_test_1.it)('customer_license に未登録の license_no は 400 を返し、アクセス制御APIを呼ばない', async () => {
            const res = await postMcp(baseUrl, { tenantId: LICENSE_UNKNOWN, headers: STATIC_TOKEN_HEADERS });
            await assertJsonRpcError(res, 400, types_js_1.ErrorCode.InvalidRequest, 'Unknown license_no');
            strict_1.default.deepStrictEqual(receivedLicenseNos, []);
        });
    });
    (0, node_test_1.describe)('OAuth のディスカバリー（GET /.well-known/oauth-protected-resource/:tenantId/mcp）', () => {
        function getProtectedResource(tenantId) {
            return fetch(`${baseUrl}/.well-known/oauth-protected-resource/${encodeURIComponent(tenantId)}/mcp`);
        }
        (0, node_test_1.it)('mcpEnabled=true なら、認可サーバーを返す', async () => {
            const res = await getProtectedResource(LICENSE_ENABLED);
            strict_1.default.strictEqual(res.status, 200);
            const body = await res.json();
            strict_1.default.strictEqual(body.authorization_servers.length, 1);
            strict_1.default.deepStrictEqual(receivedLicenseNos, [LICENSE_ENABLED]);
        });
        (0, node_test_1.it)('mcpEnabled=false なら、authorization_servers を空で返す（OAuth を始めさせない）', async () => {
            const res = await getProtectedResource(LICENSE_DISABLED);
            strict_1.default.strictEqual(res.status, 200);
            strict_1.default.deepStrictEqual(await res.json(), {
                resource: `${baseUrl}/${LICENSE_DISABLED}/mcp`,
                authorization_servers: [],
            });
        });
        (0, node_test_1.it)('アクセス制御APIで判定できない場合も、authorization_servers を空で返す（fail-closed）', async () => {
            const res = await getProtectedResource(LICENSE_SERVER_ERROR);
            strict_1.default.strictEqual(res.status, 200);
            strict_1.default.deepStrictEqual((await res.json()).authorization_servers, []);
        });
        (0, node_test_1.it)('customer_license に未登録の license_no は、アクセス制御APIを呼ばずに空で返す', async () => {
            const res = await getProtectedResource(LICENSE_UNKNOWN);
            strict_1.default.deepStrictEqual((await res.json()).authorization_servers, []);
            strict_1.default.deepStrictEqual(receivedLicenseNos, []);
        });
    });
    (0, node_test_1.describe)('アクセス制御APIの呼び出し回数（キャッシュ）', () => {
        (0, node_test_1.it)('POST /mcp の 403 に続くディスカバリーでは、アクセス制御APIを呼び直さない', async () => {
            const postRes = await postMcp(baseUrl, { tenantId: LICENSE_DISABLED });
            const discoveryRes = await fetch(`${baseUrl}/.well-known/oauth-protected-resource/${LICENSE_DISABLED}/mcp`);
            strict_1.default.strictEqual(postRes.status, 403);
            strict_1.default.deepStrictEqual((await discoveryRes.json()).authorization_servers, []);
            strict_1.default.deepStrictEqual(receivedLicenseNos, [LICENSE_DISABLED]);
        });
        (0, node_test_1.it)('取得に失敗した結果は使い回さず、次のリクエストで呼び直す', async () => {
            await postMcp(baseUrl, { tenantId: LICENSE_SERVER_ERROR, headers: STATIC_TOKEN_HEADERS });
            await postMcp(baseUrl, { tenantId: LICENSE_SERVER_ERROR, headers: STATIC_TOKEN_HEADERS });
            strict_1.default.deepStrictEqual(receivedLicenseNos, [LICENSE_SERVER_ERROR, LICENSE_SERVER_ERROR]);
        });
    });
});
