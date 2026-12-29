import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'vitest';
import { buildOpenAiMcp, validateOpenAiAuth, validateOpenAiMcp } from './openai.js';

const schema = 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json';
const server = { type: 'streamable-http', url: 'https://bulkgrid.com/api/v1/mcp' };
const auth = {
  type: 'oauth',
  authorizationUrl: 'https://zbzdboyxybbsotsusbrq.supabase.co/auth/v1/oauth/authorize',
  tokenUrl: 'https://zbzdboyxybbsotsusbrq.supabase.co/auth/v1/oauth/token',
  registrationUrl: 'https://zbzdboyxybbsotsusbrq.supabase.co/auth/v1/oauth/clients/register',
  client: { mode: 'dcr' },
};
const portable = { $schema: schema, mcpServers: { bulkgrid: server } };

function encode(value: unknown): Buffer {
  return Buffer.from(JSON.stringify(value));
}

function submission(serverEntry: unknown): Buffer {
  return encode({ $schema: schema, mcpServers: { bulkgrid: serverEntry } });
}

describe('OpenAI MCP submission metadata', () => {
  it('builds the verified OAuth extension without changing the portable input', async () => {
    const source = encode(portable);
    const output = await buildOpenAiMcp(source);
    const authSource = JSON.parse(
      await readFile(new URL('../../packages/agent-core/metadata/openai-auth.json', import.meta.url), 'utf8'),
    ) as unknown;
    validateOpenAiAuth(authSource);
    validateOpenAiMcp(output);
    assert.deepEqual(JSON.parse(output.toString('utf8')), {
      $schema: schema,
      mcpServers: { bulkgrid: { ...server, extensions: { 'com.openai': { auth: authSource } } } },
    });
    assert.deepEqual(JSON.parse(source.toString('utf8')), portable);
  });

  it('accepts OAuth with dynamic client registration', () => {
    assert.doesNotThrow(() => validateOpenAiAuth(auth));
    assert.doesNotThrow(() => validateOpenAiMcp(submission({ ...server, extensions: { 'com.openai': { auth } } })));
  });

  it.each(['type', 'authorizationUrl', 'tokenUrl', 'registrationUrl', 'client'])('rejects a missing %s', (field) => {
    const incomplete: Record<string, unknown> = { ...auth };
    delete incomplete[field];
    assert.throws(() => validateOpenAiAuth(incomplete));
  });

  it.each(['none', 'mixed', 'basic', '', null])('rejects unsupported Bulkgrid auth type %s', (type) => {
    assert.throws(() => validateOpenAiAuth({ ...auth, type }), /must use oauth/);
  });

  it.each(['authorizationUrl', 'tokenUrl', 'registrationUrl'])('rejects unsafe %s values', (field) => {
    for (const value of [
      undefined,
      '',
      'not a URL',
      'http://auth.example.com/path',
      'https://user:password@auth.example.com/path',
      'https://auth.example.com/path?token=secret',
      'https://auth.example.com/path#fragment',
    ]) {
      assert.throws(() => validateOpenAiAuth({ ...auth, [field]: value }));
    }
  });

  it('rejects unverified endpoints, reused endpoints and normalized URLs', () => {
    assert.throws(() => validateOpenAiAuth({ ...auth, tokenUrl: 'https://other.example.com/token' }), /verified Bulkgrid issuer/);
    assert.throws(() => validateOpenAiAuth({ ...auth, tokenUrl: auth.authorizationUrl }), /verified Bulkgrid issuer/);
    assert.throws(() => validateOpenAiAuth({ ...auth, tokenUrl: ` ${auth.tokenUrl}` }), /credential-free HTTPS/);
    assert.throws(() => validateOpenAiAuth({ ...auth, tokenUrl: auth.tokenUrl.replace('/token', '/x/../token') }), /credential-free HTTPS/);
  });

  it.each([undefined, null, {}, { mode: 'provided', clientId: 'example' }, { mode: 'cimd' }, { mode: 'unknown' }])(
    'rejects unsupported client configuration %s',
    (client) => {
      assert.throws(() => validateOpenAiAuth({ ...auth, client }));
    },
  );

  it('rejects secrets and unrelated properties at every auth level', () => {
    assert.throws(() => validateOpenAiAuth({ ...auth, clientSecret: 'example' }), /unsupported field/);
    assert.throws(() => validateOpenAiAuth({ ...auth, client: { mode: 'dcr', clientSecret: 'example' } }), /unsupported field/);
    assert.throws(
      () => validateOpenAiMcp(submission({ ...server, extensions: { 'com.openai': { auth, secret: 'example' } } })),
      /unsupported field/,
    );
    assert.throws(
      () => validateOpenAiMcp(submission({ ...server, extensions: { 'com.openai': { auth }, other: {} } })),
      /unsupported field/,
    );
    assert.throws(() => validateOpenAiMcp(submission({ ...server, extensions: {} })), /required/);
  });

  it('rejects extensions, credentials and unknown fields in portable input', async () => {
    for (const serverEntry of [
      { ...server, extensions: { 'com.openai': { auth } } },
      { ...server, headers: { Authorization: 'Bearer example' } },
      { ...server, unknown: true },
      { ...server, url: 'https://user:password@bulkgrid.com/api/v1/mcp' },
      { ...server, url: 'https://other.example.com/mcp' },
    ]) {
      await assert.rejects(buildOpenAiMcp(submission(serverEntry)));
    }
  });

  it('rejects malformed or unexpected MCP documents', async () => {
    await assert.rejects(buildOpenAiMcp(Buffer.from('{')), /valid JSON/);
    await assert.rejects(buildOpenAiMcp(encode({ ...portable, extra: true })), /unsupported field/);
    await assert.rejects(buildOpenAiMcp(encode({ ...portable, mcpServers: { another: server } })), /unsupported field/);
    assert.throws(() => validateOpenAiMcp(encode(portable)), /extensions are required/);
  });
});
