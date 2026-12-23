"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LICENSE_NO_HEADER = void 0;
exports.trimTrailingSlash = trimTrailingSlash;
// クラウド版の社内API（APIキー取得・API利用枠オプション・MCPアクセス制御）にライセンスNoを渡すヘッダー名
exports.LICENSE_NO_HEADER = 'license-no';
/**
 * URL 末尾のスラッシュを1つ取り除く.
 *
 * @export
 * @param {string} url URL
 * @return {*}  {string} 末尾のスラッシュを除いた URL
 */
function trimTrailingSlash(url) {
    return url.endsWith('/') ? url.slice(0, -1) : url;
}
