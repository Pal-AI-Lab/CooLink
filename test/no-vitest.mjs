/** Cortico 的测试件(FakeLLM 等)顺带引了 vitest 的断言;连测的 Core 不在 vitest 里跑,给一个空的。 */
import { registerHooks } from 'node:module';
registerHooks({ resolve: (id, ctx, next) => (id === 'vitest' ? { url: 'data:text/javascript,export const expect = () => { throw new Error("not in vitest"); };', shortCircuit: true } : next(id, ctx)) });
