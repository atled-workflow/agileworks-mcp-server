"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const admin_allowed_operations_1 = require("../../tool-definitions/admin-allowed-operations");
const filter_allowed_operations_1 = __importDefault(require("../../tool-definitions/filter-allowed-operations"));
// ─────────────────────────────────────────────────────────────
// tool-definitions/filter-allowed-operations.ts（createOperationFilter）のテスト
//
// orval の input.override.transformer に渡す関数が、MCP サーバーの種類ごとの
// 許可オペレーション一覧に無い operationId を OpenAPI spec から取り除くことを検証する。
//
// 検証対象:
//   - 許可されたオペレーションは残し、許可されていないオペレーションは削除する
//   - operationId の比較は大文字小文字を区別しない
//   - operationId の無いオペレーション・HTTP メソッド以外のキーは削除しない
//   - paths が無い spec でも例外にならない
//   - user（許可オペレーション未定義）ではすべてのオペレーションを削除する
// ─────────────────────────────────────────────────────────────
// 許可されていないことが確実な operationId
const NOT_ALLOWED_OPERATION_ID = 'NotAllowedOperationForTest';
// admin で許可されている operationId（openapi.yaml 上の表記を想定して先頭を大文字にする）
const allowedOperationId = admin_allowed_operations_1.ALLOWED_OPERATIONS[0].operationId;
const allowedOperationIdInSpec = allowedOperationId.charAt(0).toUpperCase() + allowedOperationId.slice(1);
function createSpec() {
    return {
        openapi: '3.0.0',
        paths: {
            '/allowed': {
                parameters: [{ name: 'common', in: 'query' }],
                post: { operationId: allowedOperationIdInSpec },
                get: { operationId: NOT_ALLOWED_OPERATION_ID },
            },
            '/not-allowed': {
                put: { operationId: `${NOT_ALLOWED_OPERATION_ID}Put` },
                delete: { operationId: `${NOT_ALLOWED_OPERATION_ID}Delete` },
                patch: { operationId: `${NOT_ALLOWED_OPERATION_ID}Patch` },
                options: { operationId: `${NOT_ALLOWED_OPERATION_ID}Options` },
                head: { operationId: `${NOT_ALLOWED_OPERATION_ID}Head` },
                trace: { operationId: `${NOT_ALLOWED_OPERATION_ID}Trace` },
            },
            '/no-operation-id': {
                get: { summary: 'operationId なし' },
            },
        },
    };
}
(0, node_test_1.describe)('createOperationFilter', () => {
    (0, node_test_1.describe)('admin', () => {
        const filter = (0, filter_allowed_operations_1.default)('admin');
        (0, node_test_1.it)('許可されたオペレーションは残す（openapi.yaml 側が先頭大文字でも一致とみなす）', () => {
            const result = filter(createSpec());
            strict_1.default.deepStrictEqual(result.paths['/allowed'].post, { operationId: allowedOperationIdInSpec });
        });
        (0, node_test_1.it)('許可されていないオペレーションは削除する', () => {
            const result = filter(createSpec());
            strict_1.default.strictEqual(result.paths['/allowed'].get, undefined);
            strict_1.default.ok(!('get' in result.paths['/allowed']));
        });
        (0, node_test_1.it)('すべての HTTP メソッド（put/delete/patch/options/head/trace）が判定対象になる', () => {
            const result = filter(createSpec());
            strict_1.default.deepStrictEqual(result.paths['/not-allowed'], {});
        });
        (0, node_test_1.it)('全オペレーションが削除されてもパス自体は残す', () => {
            const result = filter(createSpec());
            strict_1.default.ok('/not-allowed' in result.paths);
        });
        (0, node_test_1.it)('HTTP メソッド以外のキー（parameters）は削除しない', () => {
            const result = filter(createSpec());
            strict_1.default.deepStrictEqual(result.paths['/allowed'].parameters, [{ name: 'common', in: 'query' }]);
        });
        (0, node_test_1.it)('operationId の無いオペレーションは削除しない', () => {
            const result = filter(createSpec());
            strict_1.default.deepStrictEqual(result.paths['/no-operation-id'].get, { summary: 'operationId なし' });
        });
        (0, node_test_1.it)('operationId がすべて小文字でも許可されたオペレーションとして残す', () => {
            const spec = { paths: { '/lower': { post: { operationId: allowedOperationId.toLowerCase() } } } };
            const result = filter(spec);
            strict_1.default.ok(result.paths['/lower'].post);
        });
        (0, node_test_1.it)('ALLOWED_OPERATIONS のすべての operationId を残す', () => {
            const paths = {};
            admin_allowed_operations_1.ALLOWED_OPERATIONS.forEach(({ operationId }, index) => {
                paths[`/op${index}`] = { post: { operationId } };
            });
            const result = filter({ paths });
            const remaining = Object.values(result.paths).filter((pathItem) => pathItem.post).length;
            strict_1.default.strictEqual(remaining, admin_allowed_operations_1.ALLOWED_OPERATIONS.length);
        });
        (0, node_test_1.it)('受け取った spec を直接書き換えて同じオブジェクトを返す', () => {
            const spec = createSpec();
            const result = filter(spec);
            strict_1.default.strictEqual(result, spec);
            strict_1.default.strictEqual(spec.paths['/allowed'].get, undefined);
        });
        (0, node_test_1.it)('paths が無い spec でも例外にならず、そのまま返す', () => {
            const spec = { openapi: '3.0.0' };
            strict_1.default.deepStrictEqual(filter(spec), { openapi: '3.0.0' });
        });
        (0, node_test_1.it)('paths 以外（components など）は変更しない', () => {
            const spec = { ...createSpec(), components: { schemas: { Doc: { type: 'object' } } } };
            const result = filter(spec);
            strict_1.default.deepStrictEqual(result.components, { schemas: { Doc: { type: 'object' } } });
        });
    });
    (0, node_test_1.describe)('user（許可オペレーション未定義）', () => {
        const filter = (0, filter_allowed_operations_1.default)('user');
        (0, node_test_1.it)('admin で許可されているオペレーションも含め、operationId を持つオペレーションをすべて削除する', () => {
            const result = filter(createSpec());
            strict_1.default.deepStrictEqual(result.paths['/allowed'], { parameters: [{ name: 'common', in: 'query' }] });
            strict_1.default.deepStrictEqual(result.paths['/not-allowed'], {});
        });
        (0, node_test_1.it)('operationId の無いオペレーションは削除しない', () => {
            const result = filter(createSpec());
            strict_1.default.deepStrictEqual(result.paths['/no-operation-id'].get, { summary: 'operationId なし' });
        });
    });
    (0, node_test_1.it)('種類ごとに独立したフィルターを生成する（admin と user で結果が異なる）', () => {
        const adminResult = (0, filter_allowed_operations_1.default)('admin')(createSpec());
        const userResult = (0, filter_allowed_operations_1.default)('user')(createSpec());
        strict_1.default.ok(adminResult.paths['/allowed'].post);
        strict_1.default.strictEqual(userResult.paths['/allowed'].post, undefined);
    });
});
