"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const admin_allowed_operations_1 = require("../../tool-definitions/admin-allowed-operations");
const allowed_operations_factory_1 = require("../../tool-definitions/allowed-operations-factory");
// ─────────────────────────────────────────────────────────────
// tool-definitions/ の許可オペレーション定義のテスト
//
// 検証対象:
//   - admin-allowed-operations.ts（ALLOWED_OPERATIONS）の定義の整合性
//     （operationId / toolName の重複、命名規則、annotations の組み合わせ）
//   - allowed-operations-factory.ts（getAllowedOperations）が MCP サーバーの種類ごとに
//     小文字化した operationId のセットを返すこと
// ─────────────────────────────────────────────────────────────
(0, node_test_1.describe)('ALLOWED_OPERATIONS（管理者権限ありの許可オペレーション一覧）', () => {
    (0, node_test_1.it)('1件以上定義されている', () => {
        strict_1.default.ok(admin_allowed_operations_1.ALLOWED_OPERATIONS.length > 0);
    });
    (0, node_test_1.it)('operationId が重複していない（大文字小文字を区別せず比較）', () => {
        const ids = admin_allowed_operations_1.ALLOWED_OPERATIONS.map(({ operationId }) => operationId.toLowerCase());
        const duplicated = ids.filter((id, index) => ids.indexOf(id) !== index);
        strict_1.default.deepStrictEqual(duplicated, []);
    });
    (0, node_test_1.it)('toolName が重複していない', () => {
        const names = admin_allowed_operations_1.ALLOWED_OPERATIONS.map(({ toolName }) => toolName);
        const duplicated = names.filter((name, index) => names.indexOf(name) !== index);
        strict_1.default.deepStrictEqual(duplicated, []);
    });
    (0, node_test_1.it)('operationId は orval と同じ規則で正規化済み（先頭 1 文字が小文字）', () => {
        const invalid = admin_allowed_operations_1.ALLOWED_OPERATIONS
            .map(({ operationId }) => operationId)
            .filter((operationId) => !/^[a-z][A-Za-z0-9]*$/.test(operationId));
        strict_1.default.deepStrictEqual(invalid, []);
    });
    (0, node_test_1.it)('toolName は agileworks_<動詞>_<名詞> 形式（小文字・アンダースコア区切り）', () => {
        const invalid = admin_allowed_operations_1.ALLOWED_OPERATIONS
            .map(({ toolName }) => toolName)
            .filter((toolName) => !/^agileworks_[a-z0-9]+(_[a-z0-9]+)+$/.test(toolName));
        strict_1.default.deepStrictEqual(invalid, []);
    });
    (0, node_test_1.it)('readOnlyHint: true の操作に destructiveHint: true は付与しない', () => {
        const invalid = admin_allowed_operations_1.ALLOWED_OPERATIONS
            .filter(({ readOnlyHint, destructiveHint }) => readOnlyHint && destructiveHint === true)
            .map(({ operationId }) => operationId);
        strict_1.default.deepStrictEqual(invalid, []);
    });
});
(0, node_test_1.describe)('getAllowedOperations', () => {
    (0, node_test_1.it)('admin: ALLOWED_OPERATIONS の operationId を小文字化したセットを返す', () => {
        const expected = new Set(admin_allowed_operations_1.ALLOWED_OPERATIONS.map(({ operationId }) => operationId.toLowerCase()));
        strict_1.default.deepStrictEqual((0, allowed_operations_factory_1.getAllowedOperations)('admin'), expected);
    });
    (0, node_test_1.it)('admin: 件数が ALLOWED_OPERATIONS と一致する（重複による取りこぼしがない）', () => {
        strict_1.default.strictEqual((0, allowed_operations_factory_1.getAllowedOperations)('admin').size, admin_allowed_operations_1.ALLOWED_OPERATIONS.length);
    });
    (0, node_test_1.it)('admin: セットの要素はすべて小文字', () => {
        for (const operationId of (0, allowed_operations_factory_1.getAllowedOperations)('admin')) {
            strict_1.default.strictEqual(operationId, operationId.toLowerCase());
        }
    });
    (0, node_test_1.it)('admin: 代表的なオペレーション（getDoc）を含み、元の大文字を含む表記では含まない', () => {
        const allowed = (0, allowed_operations_factory_1.getAllowedOperations)('admin');
        strict_1.default.ok(allowed.has('getdoc'));
        strict_1.default.ok(!allowed.has('getDoc'));
    });
    (0, node_test_1.it)('user: 許可オペレーション未定義のため空のセットを返す', () => {
        strict_1.default.strictEqual((0, allowed_operations_factory_1.getAllowedOperations)('user').size, 0);
    });
    (0, node_test_1.it)('呼び出しごとに新しいセットを返す（呼び出し側の変更が他に影響しない）', () => {
        const first = (0, allowed_operations_factory_1.getAllowedOperations)('admin');
        first.clear();
        strict_1.default.strictEqual((0, allowed_operations_factory_1.getAllowedOperations)('admin').size, admin_allowed_operations_1.ALLOWED_OPERATIONS.length);
    });
});
