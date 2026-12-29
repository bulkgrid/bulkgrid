import { lstat, readFile } from 'node:fs/promises';
import { assert, isRecord } from './shared.js';

interface OpenAiAuth {
  readonly type: 'oauth';
  readonly authorizationUrl: string;
  readonly tokenUrl: string;
  readonly registrationUrl: string;
  readonly client: { readonly mode: 'dcr' };
}

const MCP_SCHEMA = 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json';
const MCP_URL = 'https://bulkgrid.com/api/v1/mcp';
const OAUTH_BASE = 'https://zbzdboyxybbsotsusbrq.supabase.co/auth/v1/oauth';
const AUTH_SOURCE = new URL('../../packages/agent-core/metadata/openai-auth.json', import.meta.url);

function assertKeys(value: Record<string, unknown>, keys: readonly string[], label: string) {
  for (const key of Object.keys(value)) {
    assert(keys.includes(key), `${label} contains an unsupported field`);
  }
}

function parseJson(contents: Buffer, label: string): unknown {
  try {
    return JSON.parse(contents.toString('utf8')) as unknown;
  } catch {
    throw new Error(`${label} must contain valid JSON`);
  }
}

function httpsUrl(value: unknown, label: string): URL {
  assert(typeof value === 'string', `${label} must be an HTTPS URL`);
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${label} must be an HTTPS URL`);
  }
  assert(
    url.protocol === 'https:' &&
      url.hostname &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.href === value,
    `${label} must be a credential-free HTTPS URL without a query or fragment`,
  );
  return url;
}

// Bulkgrid requires OAuth for all tools and advertises dynamic client registration.
export function validateOpenAiAuth(value: unknown): asserts value is OpenAiAuth {
  assert(isRecord(value), 'OpenAI auth must be an object');
  assertKeys(value, ['type', 'authorizationUrl', 'tokenUrl', 'registrationUrl', 'client'], 'OpenAI auth');
  assert(value.type === 'oauth', 'Bulkgrid OpenAI auth must use oauth');
  assert(isRecord(value.client), 'OpenAI auth.client is required');
  assertKeys(value.client, ['mode'], 'OpenAI auth.client');
  assert(value.client.mode === 'dcr', 'Bulkgrid OpenAI auth.client.mode must be dcr');

  httpsUrl(value.authorizationUrl, 'OpenAI authorizationUrl');
  httpsUrl(value.tokenUrl, 'OpenAI tokenUrl');
  httpsUrl(value.registrationUrl, 'OpenAI registrationUrl');
  assert(
    value.authorizationUrl === `${OAUTH_BASE}/authorize` &&
      value.tokenUrl === `${OAUTH_BASE}/token` &&
      value.registrationUrl === `${OAUTH_BASE}/clients/register`,
    'OpenAI OAuth endpoints must match the verified Bulkgrid issuer',
  );
}

function validateServer(value: unknown, submission: boolean): asserts value is Record<string, unknown> {
  assert(isRecord(value), 'Bulkgrid MCP server must be an object');
  assertKeys(value, submission ? ['type', 'url', 'extensions'] : ['type', 'url', 'headers'], 'Bulkgrid MCP server');
  assert(value.type === 'streamable-http', 'Bulkgrid MCP server must use streamable-http');
  httpsUrl(value.url, 'Bulkgrid MCP server URL');
  assert(value.url === MCP_URL, 'Bulkgrid MCP server URL must match the verified endpoint');
  if ('headers' in value) {
    assert(isRecord(value.headers) && Object.keys(value.headers).length === 0, 'OpenAI submission cannot include MCP headers');
  }
  if (submission) {
    assert(isRecord(value.extensions), 'OpenAI MCP extensions are required');
    assertKeys(value.extensions, ['com.openai'], 'MCP extensions');
    const openAi = value.extensions['com.openai'];
    assert(isRecord(openAi), 'MCP com.openai extension is required');
    assertKeys(openAi, ['auth'], 'MCP com.openai extension');
    validateOpenAiAuth(openAi.auth);
  }
}

function validateMcp(value: unknown, submission: boolean): asserts value is Record<string, unknown> {
  assert(isRecord(value), 'MCP configuration must be an object');
  assertKeys(value, ['$schema', 'mcpServers'], 'MCP configuration');
  assert(value.$schema === MCP_SCHEMA, 'MCP configuration must identify Agent Plugins 1.0.0');
  assert(isRecord(value.mcpServers), 'MCP servers must be an object');
  assertKeys(value.mcpServers, ['bulkgrid'], 'MCP servers');
  validateServer(value.mcpServers.bulkgrid, submission);
}

export function validateOpenAiMcp(contents: Buffer) {
  validateMcp(parseJson(contents, 'OpenAI MCP configuration'), true);
}

export async function buildOpenAiMcp(portable: Buffer): Promise<Buffer> {
  const mcp = parseJson(portable, 'Portable MCP configuration');
  validateMcp(mcp, false);
  assert(isRecord(mcp.mcpServers), 'MCP servers must be an object');
  const server = mcp.mcpServers.bulkgrid;
  assert(isRecord(server), 'Bulkgrid MCP server must be an object');

  const sourceInfo = await lstat(AUTH_SOURCE);
  const sourceDirectory = await lstat(new URL('./', AUTH_SOURCE));
  assert(
    sourceInfo.isFile() && !sourceInfo.isSymbolicLink() && sourceDirectory.isDirectory() && !sourceDirectory.isSymbolicLink(),
    'OpenAI auth source must be a regular file in a regular directory',
  );
  const auth = parseJson(await readFile(AUTH_SOURCE), 'OpenAI auth source');
  validateOpenAiAuth(auth);
  const submission = {
    $schema: mcp.$schema,
    mcpServers: {
      bulkgrid: {
        type: server.type,
        url: server.url,
        extensions: { 'com.openai': { auth } },
      },
    },
  };
  const contents = Buffer.from(`${JSON.stringify(submission, null, 2)}\n`);
  validateOpenAiMcp(contents);
  return contents;
}
