"use strict";
/**
 * build スクリプト（generate-register-tools.ts / fix-handlers-imports.ts）が
 * どの MCP サーバー向けの生成物を処理するかを、コマンドライン引数から決定する。
 *
 * package.json の build スクリプトで `tsx <script> admin` のように第1引数で指定する。
 * サーバー種別ごとの設定（対応表）は各スクリプト側で定義し、ここでは引数の検証と選択のみ行う。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.selectBuildTarget = selectBuildTarget;
/**
 * コマンドライン引数をキーとして対応表から設定を選んで返す。
 * 未指定・対応表に無い値の場合は例外を投げ、build を失敗させる。
 *
 * 対応表は Partial で受け取るため、実装途中で一部の種類の設定が未定義でもよい
 * （未定義の種類を指定した場合は「対応表に無い値」と同じく例外になる）。
 *
 * @param scriptName エラーメッセージに出すスクリプト名
 * @param targets MCP サーバーの種類をキーとする設定の対応表
 * @param arg コマンドライン引数（通常は process.argv[2]）
 */
function selectBuildTarget(scriptName, targets, arg) {
    const target = Object.entries(targets).find(([kind]) => kind === arg)?.[1];
    if (target === undefined) {
        const validTargets = Object.keys(targets).join(' | ');
        throw new Error(`[${scriptName}] ビルド対象を第1引数で指定してください（${validTargets}）。指定値: ${arg ?? '(なし)'}`);
    }
    return target;
}
