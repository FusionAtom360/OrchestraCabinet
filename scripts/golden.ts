// Regenerates golden PDFs and text extracts. Review every diff by hand before committing.
import { spawnSync } from 'node:child_process';

const r = spawnSync('pnpm', ['vitest', 'run', 'src/pdf'], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, UPDATE_GOLDEN: '1' },
});
process.exit(r.status ?? 1);
