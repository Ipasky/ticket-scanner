// Inyectado en todo el bundle: `process` y `Buffer` como en Node.
import { Buffer } from 'buffer';

const env = (globalThis.__ENV ||= {});
export const process = globalThis.process || {
    env,
    cwd: () => '/',
    platform: 'browser',
    version: 'v24.0.0',
    versions: {},
    argv: [],
    nextTick: (fn, ...a) => queueMicrotask(() => fn(...a)),
    on: () => {},
    exit: () => {},
    stdout: { write: () => true },
    stderr: { write: () => true },
    emitWarning: () => {},
    memoryUsage: () => ({})
};
globalThis.process = process;
globalThis.Buffer = globalThis.Buffer || Buffer;
export { Buffer };
