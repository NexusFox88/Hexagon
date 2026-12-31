import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { publicBlockers } from './release-audit.js';

const folder = process.argv[2];
if (!folder) throw new Error('sdk_archive_directory_required');
const blockers = await publicBlockers(resolve('.'), 'github_sdk_archives');
if (blockers.length) throw new Error(blockers.join(', '));
const expected = await readFile('sdk/release/0.3.0.sha256', 'utf8');
const actual = execFileSync('python3', ['testing/sdk_release/audit.py', resolve(folder)], {
  encoding: 'utf8',
});
if (actual !== expected) throw new Error('unreviewed_sdk_archive');
console.log('Verified all three SDK assets for NexusFox88/Hexagon release sdk-v0.3.0');
