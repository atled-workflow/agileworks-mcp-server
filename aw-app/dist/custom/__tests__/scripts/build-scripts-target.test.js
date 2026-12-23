"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_child_process_1 = require("node:child_process");
const node_path_1 = __importDefault(require("node:path"));
const node_test_1 = require("node:test");
// ─────────────────────────────────────────────────────────────
// build スクリプト（generate-register-tools.ts / fix-handlers-imports.ts）の
// ビルド対象指定（第1引数）のテスト
//
// 両スクリプトは import した時点で処理を実行する構成のため、子プロセスとして起動して検証する。
// 生成物（src/generated/）を書き換えないよう、ビルド対象の選択で失敗するケースだけを扱う
// （ビルド対象の選択はファイルの読み書きより前に行われる）。
//
// 検証対象:
//   - 引数なし → 異常終了し、指定方法のエラーメッセージを出す
//   - 未実装の user・存在しない値 → 異常終了し、指定値をエラーメッセージに出す
// ─────────────────────────────────────────────────────────────
const APP_ROOT = node_path_1.default.resolve(__dirname, '..', '..', '..', '..');
function runScript(scriptName, args) {
    const result = (0, node_child_process_1.spawnSync)(process.execPath, ['--import', 'tsx', node_path_1.default.join(APP_ROOT, 'src', 'custom', 'scripts', `${scriptName}.ts`), ...args], { cwd: APP_ROOT, encoding: 'utf-8', timeout: 60000 });
    return { status: result.status, output: `${result.stdout}${result.stderr}` };
}
for (const scriptName of ['generate-register-tools', 'fix-handlers-imports']) {
    (0, node_test_1.describe)(`${scriptName}.ts のビルド対象指定`, () => {
        (0, node_test_1.it)('引数なし → 異常終了し、admin を指定するよう案内する', () => {
            const { status, output } = runScript(scriptName, []);
            strict_1.default.notStrictEqual(status, 0, output);
            strict_1.default.ok(output.includes(`[${scriptName}] ビルド対象を第1引数で指定してください（admin）。指定値: (なし)`), output);
        });
        (0, node_test_1.it)('user（未実装）→ 異常終了する', () => {
            const { status, output } = runScript(scriptName, ['user']);
            strict_1.default.notStrictEqual(status, 0, output);
            strict_1.default.ok(output.includes('指定値: user'), output);
        });
        (0, node_test_1.it)('存在しない値 → 異常終了する', () => {
            const { status, output } = runScript(scriptName, ['guest']);
            strict_1.default.notStrictEqual(status, 0, output);
            strict_1.default.ok(output.includes('指定値: guest'), output);
        });
    });
}
