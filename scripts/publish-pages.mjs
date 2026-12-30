import { cpSync } from 'node:fs';
import { resolve } from 'node:path';

cpSync(resolve('dist'), resolve('.'), { recursive: true });
