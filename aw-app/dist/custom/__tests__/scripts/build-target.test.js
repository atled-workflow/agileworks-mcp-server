"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const build_target_1 = require("../../scripts/build-target");
// ─────────────────────────────────────────────────────────────
// scripts/build-target.ts（selectBuildTarget）のテスト
//
// build スクリプト（generate-register-tools.ts / fix-handlers-imports.ts）が
// コマンドライン引数（admin / user）から処理対象の設定を選ぶ処理を検証する。
//
// 検証対象:
//   - 対応表にある種類を指定した場合、その設定を返す
//   - 引数なし・対応表に無い値・対応表で未定義（Partial）の種類を指定した場合は例外
//   - 例外メッセージにスクリプト名・指定可能な値・指定値が含まれる
// ─────────────────────────────────────────────────────────────
(0, node_test_1.describe)('selectBuildTarget', () => {
    const targets = {
        admin: { path: 'src/generated/admin/handlers.ts' },
        user: { path: 'src/generated/user/handlers.ts' },
    };
    (0, node_test_1.describe)('対応表にある種類を指定した場合', () => {
        (0, node_test_1.it)('admin を指定すると admin の設定を返す', () => {
            strict_1.default.strictEqual((0, build_target_1.selectBuildTarget)('test-script', targets, 'admin'), targets.admin);
        });
        (0, node_test_1.it)('user を指定すると user の設定を返す', () => {
            strict_1.default.strictEqual((0, build_target_1.selectBuildTarget)('test-script', targets, 'user'), targets.user);
        });
        (0, node_test_1.it)('設定値がオブジェクト以外（文字列）でもそのまま返す', () => {
            const stringTargets = { admin: 'src/generated/admin/handlers.ts' };
            strict_1.default.strictEqual((0, build_target_1.selectBuildTarget)('test-script', stringTargets, 'admin'), 'src/generated/admin/handlers.ts');
        });
    });
    (0, node_test_1.describe)('対応表から設定を選べない場合', () => {
        (0, node_test_1.it)('引数なし（undefined）→ 例外。指定値は (なし) と表示する', () => {
            strict_1.default.throws(() => (0, build_target_1.selectBuildTarget)('test-script', targets, undefined), (error) => {
                strict_1.default.ok(error instanceof Error);
                strict_1.default.strictEqual(error.message, '[test-script] ビルド対象を第1引数で指定してください（admin | user）。指定値: (なし)');
                return true;
            });
        });
        (0, node_test_1.it)('対応表に無い値 → 例外。指定値をそのまま表示する', () => {
            strict_1.default.throws(() => (0, build_target_1.selectBuildTarget)('test-script', targets, 'guest'), /^Error: \[test-script\] ビルド対象を第1引数で指定してください（admin \| user）。指定値: guest$/);
        });
        (0, node_test_1.it)('大文字小文字が異なる値（Admin）は別の値として扱い例外', () => {
            strict_1.default.throws(() => (0, build_target_1.selectBuildTarget)('test-script', targets, 'Admin'), /指定値: Admin$/);
        });
        (0, node_test_1.it)('空文字 → 例外（(なし) ではなく空の指定値として表示する）', () => {
            strict_1.default.throws(() => (0, build_target_1.selectBuildTarget)('test-script', targets, ''), /指定値: $/);
        });
        (0, node_test_1.it)('Object のプロトタイプにあるキー（toString）を指定しても設定として扱わず例外', () => {
            strict_1.default.throws(() => (0, build_target_1.selectBuildTarget)('test-script', targets, 'toString'), /指定値: toString$/);
        });
        (0, node_test_1.it)('Partial で未定義の種類（user）を指定 → 例外。指定可能な値には定義済みの種類だけを表示する', () => {
            const adminOnly = { admin: 'src/generated/admin/handlers.ts' };
            strict_1.default.throws(() => (0, build_target_1.selectBuildTarget)('fix-handlers-imports', adminOnly, 'user'), (error) => {
                strict_1.default.ok(error instanceof Error);
                strict_1.default.strictEqual(error.message, '[fix-handlers-imports] ビルド対象を第1引数で指定してください（admin）。指定値: user');
                return true;
            });
        });
        (0, node_test_1.it)('種類のキーはあるが値が undefined → 未定義と同じく例外', () => {
            const withUndefined = { admin: 'src/generated/admin/handlers.ts', user: undefined };
            strict_1.default.throws(() => (0, build_target_1.selectBuildTarget)('test-script', withUndefined, 'user'), /指定値: user$/);
        });
    });
});
