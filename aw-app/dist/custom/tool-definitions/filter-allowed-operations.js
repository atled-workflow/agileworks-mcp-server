"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = createOperationFilter;
const allowed_operations_factory_1 = require("./allowed-operations-factory");
const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];
// orval の filters.tags は「タグのいずれか一つでもマッチすれば含める」という OR 判定のため、
// 複数タグを持つオペレーション(DocAPI + DeleteAPI など)をタグ指定だけでは絞り込めない。
// そのため operationId ベースのホワイトリストで生成対象を絞り込む。
// orval の input.override.transformer に渡す関数を生成して返す。
function createOperationFilter(mcpServerKind) {
    const allowedOperations = (0, allowed_operations_factory_1.getAllowedOperations)(mcpServerKind);
    return (spec) => {
        for (const pathItem of Object.values(spec.paths ?? {})) {
            for (const method of HTTP_METHODS) {
                const operation = pathItem[method];
                if (operation?.operationId && !allowedOperations.has(operation.operationId.toLowerCase())) {
                    delete pathItem[method];
                }
            }
        }
        return spec;
    };
}
