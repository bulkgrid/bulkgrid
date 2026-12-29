import assert from 'node:assert/strict';
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { it } from 'vitest';
import { createSubmissionArchive } from './archive.js';
import { buildOpenAiMcp } from './openai.js';
import { ROOT, inventoryPackage } from './shared.js';

it('packages only the server extension change in the OpenAI ZIP', async () => {
  const archive = await createSubmissionArchive();
  const directory = path.dirname(archive);
  try {
    const extracted = path.join(directory, 'extracted');
    const portable = path.join(ROOT, 'plugins/bulkgrid');
    const inventory = await inventoryPackage(extracted);
    const original = await inventoryPackage(portable);
    assert.deepEqual(inventory.map((file) => file.path), original.map((file) => file.path));
    for (const { path: file } of original) {
      const source = await readFile(path.join(portable, file));
      const expected = file === 'mcp.json' ? await buildOpenAiMcp(source) : source;
      assert.deepEqual(await readFile(path.join(extracted, file)), expected, file);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
