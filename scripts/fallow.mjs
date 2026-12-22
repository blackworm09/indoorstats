import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';

// Keep repository analysis local, including on machines with telemetry enabled.
const launcher = fileURLToPath(new URL('../node_modules/fallow/bin/fallow', import.meta.url));
const result = spawnSync(process.execPath, [launcher, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, FALLOW_TELEMETRY_DISABLED: '1', FALLOW_UPDATE_CHECK: 'off' },
});
if (result.error) process.stderr.write(result.error.message + '\n');
process.exitCode = result.status ?? 2;
