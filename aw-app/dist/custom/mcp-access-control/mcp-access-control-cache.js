"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ACCESS_CONTROL_CACHE_MAX_ENTRIES = exports.ACCESS_CONTROL_CACHE_TTL_MS = void 0;
exports.createCachedFetcher = createCachedFetcher;
// アクセス制御設定を使い回す時間。1 回の接続で POST /mcp と OAuth のディスカバリーが続けて判定するため、
// その間はアクセス制御APIを呼び直さない（両者の間隔は 1 秒未満）。
// ON/OFF の変更は、アクセス制御APIの呼び出しを減らすためであり、OFFが反映されるまで最大60秒かかってもよい
exports.ACCESS_CONTROL_CACHE_TTL_MS = 60000;
// キャッシュするライセンス数の上限（メモリを使い続けないため）。超えたら期限切れ、次に古いものから捨てる
exports.ACCESS_CONTROL_CACHE_MAX_ENTRIES = 1000;
/**
 * アクセス制御設定の取得結果を、ライセンスNoごとに一定時間キャッシュする取得関数を作る.
 *
 * - 取得中の Promise をキャッシュするため、同じライセンスの同時リクエストでも API は 1 回だけ呼ぶ。
 * - 取得に失敗した結果はキャッシュしない（次のリクエストで呼び直す）。
 * - キャッシュはプロセス（ECS タスク）ごとに持つ。
 *
 * @export
 * @param {McpAccessControlFetcher} fetcher キャッシュが無いときに使う取得関数
 * @param {CachedFetcherOptions} [options={}] キャッシュの設定（テスト用に時刻も差し替えられる）
 * @return {*}  {CachedMcpAccessControlFetcher} キャッシュ付きの取得関数と、キャッシュを空にする関数
 */
function createCachedFetcher(fetcher, options = {}) {
    const ttlMs = options.ttlMs ?? exports.ACCESS_CONTROL_CACHE_TTL_MS;
    const maxEntries = options.maxEntries ?? exports.ACCESS_CONTROL_CACHE_MAX_ENTRIES;
    const now = options.now ?? Date.now;
    const cache = new Map();
    const fetch = (licenseNo) => {
        const cached = cache.get(licenseNo);
        if (cached && cached.expiresAt > now()) {
            return cached.response;
        }
        const response = fetcher(licenseNo);
        // 期限切れの古い項目は消してから追加し直す（Map の並びを追加した順に保つため）
        cache.delete(licenseNo);
        makeRoomFor(cache, maxEntries, now());
        cache.set(licenseNo, { response, expiresAt: now() + ttlMs });
        // 失敗した結果を使い回さないよう、失敗したら（あとから別の結果に置き換わっていなければ）取り除く
        response.catch(() => {
            if (cache.get(licenseNo)?.response === response) {
                cache.delete(licenseNo);
            }
        });
        return response;
    };
    return { fetch, clear: () => cache.clear() };
}
// 1 件追加できるよう、上限に達していれば期限切れのものを捨て、それでも足りなければ古いものから捨てる
function makeRoomFor(cache, maxEntries, currentTime) {
    if (cache.size < maxEntries) {
        return;
    }
    for (const [licenseNo, entry] of cache) {
        if (entry.expiresAt <= currentTime) {
            cache.delete(licenseNo);
        }
    }
    // Map は追加した順に並ぶので、先頭が最も古い
    while (cache.size >= maxEntries) {
        const oldest = cache.keys().next().value;
        if (oldest === undefined) {
            return;
        }
        cache.delete(oldest);
    }
}
