// Runs vitest from the folder's real path. Windows: a shell opened on "d:\..." (VS Code, Git Bash) makes vitest load
// its runner twice (d: and D:), and every test file fails with "Cannot read properties of undefined (reading 'config')".
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import path from 'node:path';

const cwd = realpathSync.native(process.cwd());
const bin = path.join(cwd, 'node_modules', 'vitest', 'vitest.mjs');
const r = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
process.exit(r.status ?? 1);
