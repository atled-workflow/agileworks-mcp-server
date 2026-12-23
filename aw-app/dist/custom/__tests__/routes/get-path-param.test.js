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
const node_test_1 = require("node:test");
// ─────────────────────────────────────────────────────────────
// routes/route.ts の getPathParam（Express 5 のパスパラメーター取得ユーティリティ）のテスト
//
// Express 5 では req.params の値が string だけでなく string[]（ワイルドカード `*name`）や
// undefined（ルートに存在しない名前）になり得るため、getPathParam でこれを吸収している。
//   - string   → そのまま返す
//   - string[] → 先頭要素を返す
//   - 上記以外（undefined / 空配列 / 文字列以外）→ undefined
//
// getPathParam は route.ts の非公開関数のため、createMcpRouter が返す Router から
// getPathParam を使うハンドラーを取り出し、任意の req.params を持つ疑似リクエストで呼び出して
// 戻り値の反映先（レスポンス）から getPathParam の挙動を検証する。
// （実 HTTP でのルーティング経由の文字列パラメーターは route.test.ts で検証している）
//
// 検証に使うハンドラー:
//   - GET /.well-known/oauth-protected-resource/:tenantId/mcp
//       getPathParam(req, 'tenantId') → resource のパス、およびオンプレ版のシステム URL
//   - GET /.well-known/oauth-authorization-server/as/:b64SystemUrl
//       getPathParam(req, 'b64SystemUrl') → システム URL のデコード元・issuer
// ─────────────────────────────────────────────────────────────
const MCP_SERVER_BASE_URL = 'https://mcp.example.test';
const SYSTEM_URL = 'http://aw.example.test/AgileWorks';
const B64_SYSTEM_URL = Buffer.from(SYSTEM_URL).toString('base64url');
const OTHER_SYSTEM_URL = 'http://other.example.test/AgileWorks';
const B64_OTHER_SYSTEM_URL = Buffer.from(OTHER_SYSTEM_URL).toString('base64url');
const PROTECTED_RESOURCE_PATH = '/.well-known/oauth-protected-resource/:tenantId/mcp';
const AUTHORIZATION_SERVER_PATH = '/.well-known/oauth-authorization-server/as/:b64SystemUrl';
// Router の内部スタックから、指定パスの GET ハンドラーを取り出す
async function getRouteHandler(path) {
    const { createMcpRouter } = await Promise.resolve().then(() => __importStar(require('../../routes/route')));
    const router = createMcpRouter({ registerTools: () => { }, mcpServerBaseUrl: MCP_SERVER_BASE_URL });
    const stack = router.stack;
    const layer = stack.find((l) => l.route?.path === path && l.route.methods.get);
    strict_1.default.ok(layer?.route, `route not found: ${path}`);
    return layer.route.stack[0].handle;
}
// 任意の params を持つ疑似リクエスト（ヘッダー・クエリは空）
function createRequest(params) {
    return {
        params,
        query: {},
        path: '/test',
        get: () => undefined,
    };
}
// status / json / end の呼び出し結果を記録する疑似レスポンス
function createResponse() {
    const captured = { statusCode: 200, body: undefined, jsonCalled: false, ended: false };
    const res = {
        status(code) {
            captured.statusCode = code;
            return this;
        },
        json(body) {
            captured.body = body;
            captured.jsonCalled = true;
            return this;
        },
        end() {
            captured.ended = true;
            return this;
        },
    };
    return { res: res, captured };
}
async function invoke(handler, params) {
    const { res, captured } = createResponse();
    await handler(createRequest(params), res);
    return captured;
}
(0, node_test_1.describe)('getPathParam', () => {
    const originalEnv = { IS_CLOUD: process.env.IS_CLOUD, SYSTEM_URL: process.env.SYSTEM_URL };
    const originalConsoleError = console.error;
    let protectedResourceHandler;
    let authorizationServerHandler;
    (0, node_test_1.before)(async () => {
        // route.ts は import 時に IS_CLOUD を読むため、import より前にオンプレモードに固定する。
        // SYSTEM_URL は空文字にして、パスパラメーターが取れない場合にシステム URL が未解決になるようにする
        process.env.IS_CLOUD = 'false';
        process.env.SYSTEM_URL = '';
        // ハンドラーのアクセスログを抑止する
        console.error = () => { };
        protectedResourceHandler = await getRouteHandler(PROTECTED_RESOURCE_PATH);
        authorizationServerHandler = await getRouteHandler(AUTHORIZATION_SERVER_PATH);
    });
    (0, node_test_1.after)(() => {
        console.error = originalConsoleError;
        for (const [key, value] of Object.entries(originalEnv)) {
            if (value === undefined) {
                delete process.env[key];
            }
            else {
                process.env[key] = value;
            }
        }
    });
    (0, node_test_1.describe)('tenantId（oauth-protected-resource）', () => {
        const tenantResource = `${MCP_SERVER_BASE_URL}/${encodeURIComponent(SYSTEM_URL)}/mcp`;
        const tenantAuthorizationServers = [`${MCP_SERVER_BASE_URL}/as/${B64_SYSTEM_URL}`];
        const unresolved = { resource: `${MCP_SERVER_BASE_URL}/mcp`, authorization_servers: [] };
        (0, node_test_1.it)('文字列: その値を返す', async () => {
            const { statusCode, body } = await invoke(protectedResourceHandler, { tenantId: SYSTEM_URL });
            strict_1.default.strictEqual(statusCode, 200);
            strict_1.default.deepStrictEqual(body, { resource: tenantResource, authorization_servers: tenantAuthorizationServers });
        });
        (0, node_test_1.it)('配列（要素1つ）: 先頭要素を返す', async () => {
            const { body } = await invoke(protectedResourceHandler, { tenantId: [SYSTEM_URL] });
            strict_1.default.deepStrictEqual(body, { resource: tenantResource, authorization_servers: tenantAuthorizationServers });
        });
        (0, node_test_1.it)('配列（要素複数）: 先頭要素だけを返す', async () => {
            const { body } = await invoke(protectedResourceHandler, { tenantId: [SYSTEM_URL, OTHER_SYSTEM_URL] });
            strict_1.default.deepStrictEqual(body, { resource: tenantResource, authorization_servers: tenantAuthorizationServers });
        });
        (0, node_test_1.it)('未定義（params にキーが無い）: undefined を返す', async () => {
            const { body } = await invoke(protectedResourceHandler, {});
            strict_1.default.deepStrictEqual(body, unresolved);
        });
        (0, node_test_1.it)('値が undefined: undefined を返す', async () => {
            const { body } = await invoke(protectedResourceHandler, { tenantId: undefined });
            strict_1.default.deepStrictEqual(body, unresolved);
        });
        (0, node_test_1.it)('空配列: undefined を返す', async () => {
            const { body } = await invoke(protectedResourceHandler, { tenantId: [] });
            strict_1.default.deepStrictEqual(body, unresolved);
        });
        (0, node_test_1.it)('文字列以外（数値）: undefined を返す', async () => {
            const { body } = await invoke(protectedResourceHandler, { tenantId: 123 });
            strict_1.default.deepStrictEqual(body, unresolved);
        });
        (0, node_test_1.it)('先頭要素が文字列以外の配列: undefined を返す', async () => {
            const { body } = await invoke(protectedResourceHandler, { tenantId: [123, SYSTEM_URL] });
            strict_1.default.deepStrictEqual(body, unresolved);
        });
        (0, node_test_1.it)('別名のパラメーターだけがある場合: 指定した名前の値しか参照しない', async () => {
            const { body } = await invoke(protectedResourceHandler, { b64SystemUrl: SYSTEM_URL });
            strict_1.default.deepStrictEqual(body, unresolved);
        });
    });
    (0, node_test_1.describe)('b64SystemUrl（oauth-authorization-server）', () => {
        (0, node_test_1.it)('文字列: その値を返す', async () => {
            const { statusCode, body } = await invoke(authorizationServerHandler, { b64SystemUrl: B64_SYSTEM_URL });
            strict_1.default.strictEqual(statusCode, 200);
            const metadata = body;
            strict_1.default.strictEqual(metadata.issuer, `${MCP_SERVER_BASE_URL}/as/${B64_SYSTEM_URL}`);
            strict_1.default.strictEqual(metadata.authorization_endpoint, `${SYSTEM_URL}/oauth/authorize`);
        });
        (0, node_test_1.it)('配列: 先頭要素を返す', async () => {
            const { statusCode, body } = await invoke(authorizationServerHandler, {
                b64SystemUrl: [B64_SYSTEM_URL, B64_OTHER_SYSTEM_URL],
            });
            strict_1.default.strictEqual(statusCode, 200);
            const metadata = body;
            strict_1.default.strictEqual(metadata.issuer, `${MCP_SERVER_BASE_URL}/as/${B64_SYSTEM_URL}`);
            strict_1.default.strictEqual(metadata.authorization_endpoint, `${SYSTEM_URL}/oauth/authorize`);
        });
        (0, node_test_1.it)('未定義: undefined を返す（デコードできず 400 になる）', async () => {
            const { statusCode, body } = await invoke(authorizationServerHandler, {});
            strict_1.default.strictEqual(statusCode, 400);
            strict_1.default.strictEqual(body, undefined);
        });
        (0, node_test_1.it)('空配列: undefined を返す（デコードできず 400 になる）', async () => {
            const { statusCode } = await invoke(authorizationServerHandler, { b64SystemUrl: [] });
            strict_1.default.strictEqual(statusCode, 400);
        });
        (0, node_test_1.it)('文字列以外（数値）: undefined を返す（デコードできず 400 になる）', async () => {
            const { statusCode } = await invoke(authorizationServerHandler, { b64SystemUrl: 123 });
            strict_1.default.strictEqual(statusCode, 400);
        });
    });
});
// ─────────────────────────────────────────────────────────────
// authorizationServerHandler: b64SystemUrl が取れない場合の 400
//
// b64SystemUrl が取れない（getPathParam が undefined または空文字を返す）場合は、
// デコードに進まず try/catch の中で明示的に例外を投げて 400 を返す。
// 実 HTTP では `/as/:b64SystemUrl` に空のセグメントは一致しない（404 になる）ため、
// 疑似リクエストで params を直接与えて検証する。
// ─────────────────────────────────────────────────────────────
(0, node_test_1.describe)('authorizationServerHandler: b64SystemUrl が取れない場合', () => {
    const originalConsoleError = console.error;
    const SUCCESS_LOG = 'GET /.well-known/oauth-authorization-server/as';
    let logs = [];
    let authorizationServerHandler;
    (0, node_test_1.before)(async () => {
        // 正常時のアクセスログ（console.error）を記録する
        console.error = (...args) => {
            logs.push(args.map(String).join(' '));
        };
        authorizationServerHandler = await getRouteHandler(AUTHORIZATION_SERVER_PATH);
    });
    (0, node_test_1.after)(() => {
        console.error = originalConsoleError;
    });
    (0, node_test_1.beforeEach)(() => {
        logs = [];
    });
    // 400 を end() で返し、メタデータ（json）もアクセスログも出さないことを確認する
    async function assertBadRequest(params) {
        const captured = await invoke(authorizationServerHandler, params);
        strict_1.default.strictEqual(captured.statusCode, 400);
        strict_1.default.strictEqual(captured.ended, true);
        strict_1.default.strictEqual(captured.jsonCalled, false);
        strict_1.default.strictEqual(captured.body, undefined);
        strict_1.default.ok(!logs.some((log) => log.includes(SUCCESS_LOG)), logs.join('\n'));
    }
    (0, node_test_1.it)('params にキーが無い → 400', async () => {
        await assertBadRequest({});
    });
    (0, node_test_1.it)('値が undefined → 400', async () => {
        await assertBadRequest({ b64SystemUrl: undefined });
    });
    (0, node_test_1.it)('値が null → 400', async () => {
        await assertBadRequest({ b64SystemUrl: null });
    });
    (0, node_test_1.it)('空文字 → 400', async () => {
        await assertBadRequest({ b64SystemUrl: '' });
    });
    (0, node_test_1.it)('空配列 → 400', async () => {
        await assertBadRequest({ b64SystemUrl: [] });
    });
    (0, node_test_1.it)('先頭要素が空文字の配列 → 400（後続の要素は使わない）', async () => {
        await assertBadRequest({ b64SystemUrl: ['', B64_SYSTEM_URL] });
    });
    (0, node_test_1.it)('文字列以外（数値）→ 400', async () => {
        await assertBadRequest({ b64SystemUrl: 123 });
    });
    (0, node_test_1.it)('対照: 取れた場合は 200 でメタデータを返し、アクセスログを出す', async () => {
        const captured = await invoke(authorizationServerHandler, { b64SystemUrl: B64_SYSTEM_URL });
        strict_1.default.strictEqual(captured.statusCode, 200);
        strict_1.default.strictEqual(captured.jsonCalled, true);
        strict_1.default.strictEqual(captured.body.issuer, `${MCP_SERVER_BASE_URL}/as/${B64_SYSTEM_URL}`);
        strict_1.default.ok(logs.some((log) => log.includes(SUCCESS_LOG)), logs.join('\n'));
    });
});
