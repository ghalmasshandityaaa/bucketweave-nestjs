// For `import`. Node.js 22.16 and older fail when CommonJS requires Nest 12, which is ESM, while the importing program is
// still loading it. Here Nest is loaded first.
import '@nestjs/common';
import '@nestjs/core';

export * from './index.js';
