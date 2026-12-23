"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const http_utils_1 = require("../../utils/http-utils");
(0, node_test_1.describe)('http-utils', () => {
    (0, node_test_1.describe)('trimTrailingSlash', () => {
        (0, node_test_1.it)('末尾のスラッシュを取り除く', () => {
            strict_1.default.strictEqual((0, http_utils_1.trimTrailingSlash)('https://example.com/api/'), 'https://example.com/api');
        });
        (0, node_test_1.it)('末尾がスラッシュでなければそのまま返す', () => {
            strict_1.default.strictEqual((0, http_utils_1.trimTrailingSlash)('https://example.com/api'), 'https://example.com/api');
        });
        (0, node_test_1.it)('取り除くのは末尾のスラッシュ1つだけ', () => {
            strict_1.default.strictEqual((0, http_utils_1.trimTrailingSlash)('https://example.com/api//'), 'https://example.com/api/');
        });
        (0, node_test_1.it)('空文字はそのまま返す', () => {
            strict_1.default.strictEqual((0, http_utils_1.trimTrailingSlash)(''), '');
        });
    });
    (0, node_test_1.describe)('LICENSE_NO_HEADER', () => {
        (0, node_test_1.it)('社内APIへライセンスNoを渡すヘッダー名は license-no', () => {
            strict_1.default.strictEqual(http_utils_1.LICENSE_NO_HEADER, 'license-no');
        });
    });
});
