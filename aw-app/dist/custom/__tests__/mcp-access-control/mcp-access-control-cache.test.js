"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const mcp_access_control_cache_1 = require("../../mcp-access-control/mcp-access-control-cache");
const TTL_MS = 1000;
function accessControl(licenseNumber, mcpEnabled = true) {
    return { licenseNumber, mcpEnabled };
}
// 呼ばれたライセンスNoを記録する取得関数
function recordingFetcher(calls) {
    return async (licenseNo) => {
        calls.push(licenseNo);
        return accessControl(licenseNo);
    };
}
(0, node_test_1.describe)('createCachedFetcher', () => {
    (0, node_test_1.it)('同じライセンスは期限内なら取得し直さず、同じ結果を返す', async () => {
        const calls = [];
        let now = 0;
        const cached = (0, mcp_access_control_cache_1.createCachedFetcher)(recordingFetcher(calls), { ttlMs: TTL_MS, now: () => now });
        const first = await cached.fetch('license-001');
        now = TTL_MS - 1;
        const second = await cached.fetch('license-001');
        strict_1.default.deepStrictEqual(calls, ['license-001']);
        strict_1.default.strictEqual(second, first);
    });
    (0, node_test_1.it)('期限が切れたら取得し直す（ON/OFF の変更が反映される）', async () => {
        const calls = [];
        let now = 0;
        const cached = (0, mcp_access_control_cache_1.createCachedFetcher)(recordingFetcher(calls), { ttlMs: TTL_MS, now: () => now });
        await cached.fetch('license-001');
        now = TTL_MS;
        await cached.fetch('license-001');
        strict_1.default.deepStrictEqual(calls, ['license-001', 'license-001']);
    });
    (0, node_test_1.it)('ライセンスごとに別々にキャッシュする', async () => {
        const calls = [];
        const cached = (0, mcp_access_control_cache_1.createCachedFetcher)(recordingFetcher(calls), { ttlMs: TTL_MS, now: () => 0 });
        const a = await cached.fetch('license-001');
        const b = await cached.fetch('license-002');
        strict_1.default.deepStrictEqual(calls, ['license-001', 'license-002']);
        strict_1.default.strictEqual(a.licenseNumber, 'license-001');
        strict_1.default.strictEqual(b.licenseNumber, 'license-002');
    });
    (0, node_test_1.it)('同じライセンスの同時リクエストでも、取得は 1 回だけ行う', async () => {
        const calls = [];
        const cached = (0, mcp_access_control_cache_1.createCachedFetcher)(recordingFetcher(calls), { ttlMs: TTL_MS, now: () => 0 });
        await Promise.all([cached.fetch('license-001'), cached.fetch('license-001')]);
        strict_1.default.deepStrictEqual(calls, ['license-001']);
    });
    (0, node_test_1.it)('取得に失敗した結果はキャッシュせず、次は取得し直す', async () => {
        const calls = [];
        let fail = true;
        const cached = (0, mcp_access_control_cache_1.createCachedFetcher)(async (licenseNo) => {
            calls.push(licenseNo);
            if (fail) {
                throw new Error('fetch failed');
            }
            return accessControl(licenseNo);
        }, { ttlMs: TTL_MS, now: () => 0 });
        await strict_1.default.rejects(() => cached.fetch('license-001'), /fetch failed/);
        fail = false;
        const result = await cached.fetch('license-001');
        strict_1.default.deepStrictEqual(calls, ['license-001', 'license-001']);
        strict_1.default.strictEqual(result.mcpEnabled, true);
    });
    (0, node_test_1.it)('上限に達したら、最も古いライセンスから捨てる', async () => {
        const calls = [];
        const cached = (0, mcp_access_control_cache_1.createCachedFetcher)(recordingFetcher(calls), { ttlMs: TTL_MS, maxEntries: 2, now: () => 0 });
        await cached.fetch('license-001');
        await cached.fetch('license-002');
        await cached.fetch('license-003'); // license-001 が捨てられる
        await cached.fetch('license-002');
        await cached.fetch('license-001');
        strict_1.default.deepStrictEqual(calls, ['license-001', 'license-002', 'license-003', 'license-001']);
    });
    (0, node_test_1.it)('clear() でキャッシュを空にすると、次は取得し直す', async () => {
        const calls = [];
        const cached = (0, mcp_access_control_cache_1.createCachedFetcher)(recordingFetcher(calls), { ttlMs: TTL_MS, now: () => 0 });
        await cached.fetch('license-001');
        cached.clear();
        await cached.fetch('license-001');
        strict_1.default.deepStrictEqual(calls, ['license-001', 'license-001']);
    });
});
