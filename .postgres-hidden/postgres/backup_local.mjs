import { spawn, spawnSync } from 'node:child_process';
import { createReadStream, createWriteStream, existsSync, mkdirSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { ZipArchive } from 'archiver';

const mode = process.argv[2];
if (mode !== '--host' && mode !== '--docker') {
  console.error('Choose --host for Node uploads or --docker for the Docker app volume.');
  process.exit(2);
}

const compose = ['compose', '--env-file', '.env.postgres', '-f', 'compose.postgres.yml'];
const destination = path.resolve('.local-data', 'backups', new Date().toISOString().replace(/[:.]/g, '-'));
mkdirSync(destination, { recursive: true, mode: 0o700 });

async function capture(args, output) {
  const child = spawn('docker', args, { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
  const completed = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve() : reject(new Error(`Docker exited with status ${code}`)));
  });
  await Promise.all([pipeline(child.stdout, createWriteStream(output, { flags: 'wx', mode: 0o600 })), completed]);
}

async function verifyDump(file) {
  const child = spawn('docker', [...compose, 'exec', '-T', 'postgres', 'pg_restore', '--list'], { stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true });
  const completed = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve() : reject(new Error('Database archive validation failed.')));
  });
  await Promise.all([pipeline(createReadStream(file), child.stdin), completed]);
}

try {
  const dump = path.join(destination, 'database.dump');
  await capture([...compose, 'exec', '-T', 'postgres', 'sh', '-c', 'exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom'], dump);
  await verifyDump(dump);
  if (mode === '--docker') {
    const volume = 'npv-shop_npv_app_data';
    if (spawnSync('docker', ['volume', 'inspect', volume], { stdio: 'ignore', windowsHide: true }).status !== 0) throw new Error('Docker application volume does not exist.');
    await capture(['run', '--rm', '--mount', `type=volume,source=${volume},target=/source,readonly`, 'postgres:16-alpine', 'tar', '-czf', '-', '-C', '/source', '.'], path.join(destination, 'app-data.tar.gz'));
  } else {
    const output = createWriteStream(path.join(destination, 'uploads.zip'), { flags: 'wx', mode: 0o600 });
    const archive = new ZipArchive({ zlib: { level: 6 } });
    const completed = new Promise((resolve, reject) => { output.once('close', resolve); output.once('error', reject); archive.once('error', reject); });
    archive.pipe(output);
    const uploads = path.resolve('.local-data', 'uploads');
    if (existsSync(uploads)) archive.directory(uploads, 'uploads');
    await archive.finalize();
    await completed;
  }
  console.log(`Backup created and database archive checked: ${destination}`);
  console.log('Keep these files private. Database and files are captured separately; stop writes for a consistent snapshot.');
} catch (error) {
  console.error(`Backup failed; do not use the incomplete directory ${destination}:`, error.message);
  process.exitCode = 1;
}
