import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const serverModule = require('./_server.cjs');

export default serverModule.default || serverModule;
