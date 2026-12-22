import { execSync } from 'node:child_process';
import { createSign } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const ROOT = resolve(__dirname, '..');
const AUDIO_DIR = join(ROOT, 'public', 'audio');
const CONFIG_PATH = join(ROOT, 'firebase-applet-config.json');

const CONTENT_TYPE = 'audio/mp4';
const CACHE_CONTROL = 'public, max-age=31536000, immutable';
const SCOPE = 'https://www.googleapis.com/auth/devstorage.read_write';

const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has('--dry-run');
const FORCE = args.has('--force');

function loadBucket() {
  const raw = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
  const bucket = String(raw.storageBucket || '').trim();
  if (!bucket) {
    throw new Error('Missing storageBucket in firebase-applet-config.json');
  }
  return bucket;
}

function tryGcloudToken(cmd) {
  try {
    const token = execSync(cmd, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 10000,
    }).trim();
    return token || null;
  } catch {
    return null;
  }
}

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=+$/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function tryServiceAccountToken(credPath) {
  if (!credPath || !existsSync(credPath)) return null;
  try {
    const sa = JSON.parse(readFileSync(credPath, 'utf8'));
    if (!sa.client_email || !sa.private_key) return null;
    const now = Math.floor(Date.now() / 1000);
    const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payload = base64Url(
      JSON.stringify({
        iss: sa.client_email,
        scope: SCOPE,
        aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600,
      })
    );
    const signer = createSign('RSA-SHA256');
    signer.update(`${header}.${payload}`);
    signer.end();
    const signature = base64Url(signer.sign(sa.private_key));
    const assertion = `${header}.${payload}.${signature}`;

    const res = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data.access_token === 'string' ? data.access_token : null;
  } catch {
    return null;
  }
}

async function getAccessToken() {
  const envToken = process.env.FIREBASE_ACCESS_TOKEN?.trim();
  if (envToken) return { token: envToken, source: 'FIREBASE_ACCESS_TOKEN' };

  const adcToken = tryGcloudToken('gcloud auth application-default print-access-token');
  if (adcToken) return { token: adcToken, source: 'gcloud ADC' };

  const gcloudToken = tryGcloudToken('gcloud auth print-access-token');
  if (gcloudToken) return { token: gcloudToken, source: 'gcloud auth' };

  const saToken = await tryServiceAccountToken(process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim());
  if (saToken) return { token: saToken, source: 'GOOGLE_APPLICATION_CREDENTIALS' };

  return null;
}

function listAudioFiles() {
  if (!existsSync(AUDIO_DIR)) return [];
  return readdirSync(AUDIO_DIR)
    .filter((name) => /\.m4a$/i.test(name))
    .sort()
    .map((name) => {
      const fullPath = join(AUDIO_DIR, name);
      return { name: basename(fullPath), fullPath, size: statSync(fullPath).size };
    });
}

async function getRemoteMetadata(bucket, objectName, token) {
  const url = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(objectName)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Metadata check failed (${res.status}) for ${objectName}: ${text.slice(0, 200)}`);
  }
  return res.json();
}

async function uploadFile(bucket, objectName, fullPath, token) {
  const uploadUrl = `https://storage.googleapis.com/upload/storage/v1/b/${encodeURIComponent(bucket)}/o?uploadType=media&name=${encodeURIComponent(objectName)}`;
  const body = readFileSync(fullPath);
  const res = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': CONTENT_TYPE,
      'Cache-Control': CACHE_CONTROL,
    },
    body,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Upload failed (${res.status}) for ${objectName}: ${text.slice(0, 300)}`);
  }
  const uploaded = await res.json();
  if (uploaded.cacheControl !== CACHE_CONTROL || uploaded.contentType !== CONTENT_TYPE) {
    const patchUrl = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(objectName)}`;
    const patchRes = await fetch(patchUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contentType: CONTENT_TYPE,
        cacheControl: CACHE_CONTROL,
      }),
    });
    if (!patchRes.ok) {
      const text = await patchRes.text().catch(() => '');
      throw new Error(`Metadata patch failed (${patchRes.status}) for ${objectName}: ${text.slice(0, 200)}`);
    }
  }
}

async function main() {
  const bucket = loadBucket();
  const files = listAudioFiles();
  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  const totalMb = (totalBytes / (1024 * 1024)).toFixed(2);

  console.log(
    `[audio:upload] bucket=${bucket} files=${files.length} size=${totalMb}MB dryRun=${DRY_RUN} force=${FORCE}`
  );

  if (files.length === 0) {
    console.log('[audio:upload] No .m4a files found in public/audio.');
    return;
  }

  const auth = await getAccessToken();
  if (!auth) {
    console.log(
      'No Google Cloud / Firebase access token found. Set FIREBASE_ACCESS_TOKEN, set GOOGLE_APPLICATION_CREDENTIALS, or run `gcloud auth application-default login`.\n' +
        'Then re-run `npm run audio:upload` (or `node scripts/uploadAudioToFirebase.mjs --dry-run` to preview).'
    );
    if (DRY_RUN) {
      console.log(`[audio:upload] Dry-run preview: would inspect/upload ${files.length} files to gs://${bucket}/audio/`);
      for (const f of files) {
        console.log(`  - audio/${f.name} (${(f.size / (1024 * 1024)).toFixed(2)} MB)`);
      }
      process.exit(0);
    }
    process.exit(1);
  }

  console.log(`[audio:upload] Using credentials from ${auth.source}`);

  let uploaded = 0;
  let skipped = 0;
  let failed = 0;

  for (const file of files) {
    const objectName = `audio/${file.name}`;
    try {
      const existing = FORCE ? null : await getRemoteMetadata(bucket, objectName, auth.token);
      if (existing && Number(existing.size) === file.size) {
        skipped += 1;
        console.log(`  [skip] ${objectName} (size matches: ${file.size})`);
        continue;
      }
      if (DRY_RUN) {
        console.log(`  [would upload] ${objectName} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`);
        uploaded += 1;
        continue;
      }
      await uploadFile(bucket, objectName, file.fullPath, auth.token);
      uploaded += 1;
      console.log(`  [uploaded] ${objectName} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`);
    } catch (err) {
      failed += 1;
      console.error(`  [error] ${objectName}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  console.log(`[audio:upload] Done: uploaded=${uploaded} skipped=${skipped} failed=${failed}`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('[audio:upload] Fatal:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
