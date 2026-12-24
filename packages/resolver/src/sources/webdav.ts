import {
  TransportError,
  httpStatusStage,
  type HttpClient,
  type HttpRequest,
  type HttpResponse,
} from '@mibbeacon/transport';

import { buildHttpHeaders, parseRetryAfterMs } from './http-template';
import type {
  MibSource,
  SecretResolver,
  SourceCandidate,
  SourceFetchContext,
  SourceFetchResult,
  SourceBrowseEntry,
  WebDavSourceConfig,
} from './types';
import { DEFAULT_MIB_MAX_BYTES, validateMibContent } from './validator';

const DAV_XML_MAX_BYTES = 2 * 1024 * 1024;
const DAV_RESPONSE_CAP = 1_000;
const TIMEOUT_MS = 15_000;

/** A deliberately small, non-expanding parser for the DAV properties we use. */
export function parseDavMultistatus(
  xml: string,
  maxBytes = DAV_XML_MAX_BYTES,
): SourceBrowseEntry[] {
  if (new TextEncoder().encode(xml).byteLength > maxBytes)
    throw new Error(`WebDAV XML exceeds ${maxBytes} bytes`);
  // External identifiers (SYSTEM, PUBLIC) only exist inside these declarations,
  // so ordinary names that contain those words stay valid.
  if (/<!\s*(?:DOCTYPE|ENTITY)|<!\[CDATA\[/i.test(xml)) {
    throw new Error('WebDAV XML contains forbidden DTD or external-entity syntax');
  }
  if (!/^\s*<\?xml[\s\S]*?\?>\s*<|^\s*</.test(xml)) throw new Error('Invalid WebDAV XML');

  const responses = [
    ...xml.matchAll(/<([A-Za-z_][\w.-]*:)?response\b[^>]*>([\s\S]*?)<\/\1response\s*>/gi),
  ];
  if (responses.length > DAV_RESPONSE_CAP)
    throw new Error(`WebDAV response count exceeds ${DAV_RESPONSE_CAP}`);
  return responses.map((match) => {
    const body = match[2] ?? '';
    const href = textProperty(body, 'href');
    if (!href) throw new Error('WebDAV response is missing href');
    const resourceType =
      body.match(
        new RegExp(
          `<([A-Za-z_][\\w.-]*:)?resourcetype\\b[^>]*>([\\s\\S]*?)</\\1resourcetype\\s*>`,
          'i',
        ),
      )?.[2] ?? '';
    const sizeText = textProperty(body, 'getcontentlength');
    const modified = textProperty(body, 'getlastmodified');
    const size = sizeText && /^\d+$/.test(sizeText) ? Number(sizeText) : undefined;
    const modifiedAt = modified ? Date.parse(modified) : NaN;
    const decodedHref = decodeXmlText(href);
    return {
      name: basename(decodedHref),
      path: decodedHref,
      kind: hasElement(resourceType ?? '', 'collection') ? 'directory' : 'file',
      ...(size === undefined ? {} : { size }),
      ...(Number.isNaN(modifiedAt) ? {} : { modifiedAt }),
    };
  });
}

export class WebDavSource implements MibSource {
  readonly id: string;
  readonly kind = 'webdav' as const;
  readonly name: string;
  readonly enabled: boolean;
  readonly priority: number;
  readonly hosts: string[];
  private readonly rootUrl: URL;

  constructor(
    private readonly config: WebDavSourceConfig,
    private readonly http: HttpClient,
    private readonly resolveSecret?: SecretResolver,
  ) {
    this.id = config.id;
    this.name = config.name;
    this.enabled = config.enabled;
    this.priority = config.priority;
    this.rootUrl = resolveRoot(config.baseUrl, config.root);
    this.hosts = [this.rootUrl.host];
  }

  async browse(
    path = '',
    depthOrContext: 0 | 1 | SourceFetchContext = 1,
    maybeContext: SourceFetchContext = {},
  ): Promise<SourceBrowseEntry[]> {
    const depth = typeof depthOrContext === 'number' ? depthOrContext : 1;
    const context = typeof depthOrContext === 'number' ? maybeContext : depthOrContext;
    const target = this.resolvePath(path);
    const headers = await buildHttpHeaders(this.config.auth, this.resolveSecret);
    const response = await this.http.fetch({
      url: target.toString(),
      method: 'PROPFIND',
      headers: { ...headers, Depth: String(depth) },
      body: '',
      timeoutMs: TIMEOUT_MS,
      maxBytes: DAV_XML_MAX_BYTES,
      signal: context.signal,
    } as HttpRequest);
    if (!response.ok)
      throw new TransportError(
        `WebDAV PROPFIND failed with HTTP ${response.status}`,
        httpStatusStage(response.status),
        response.status,
      );
    const listed = withSlash(decodePath(target.pathname));
    return parseDavMultistatus(response.text).filter((entry) => {
      const path = withSlash(decodePath(this.resolveHref(entry.path).pathname));
      return path !== withSlash(decodePath(this.rootUrl.pathname)) && path !== listed;
    });
  }

  async fetch(module: string, context: SourceFetchContext = {}): Promise<SourceFetchResult> {
    if (!safeModuleName(module))
      return {
        status: 'not-found',
        module,
        sourceId: this.id,
        stage: 'configuration',
        reason: 'Invalid module path',
      };
    const entries = await this.browse('', 1, context);
    const wanted = entries.find((entry) => entry.kind === 'file' && sameModule(entry.name, module));
    if (!wanted) return { status: 'not-found', module, sourceId: this.id, stage: 'not-found' };
    const url = this.resolveHref(wanted.path);
    const headers = await buildHttpHeaders(this.config.auth, this.resolveSecret);
    const response = await this.http.fetch({
      url: url.toString(),
      headers,
      timeoutMs: TIMEOUT_MS,
      maxBytes: DEFAULT_MIB_MAX_BYTES,
      signal: context.signal,
    });
    if (response.status === 401 || response.status === 403 || response.status === 429)
      return this.notFound(module, response);
    if (!response.ok)
      return {
        status: 'not-found',
        module,
        sourceId: this.id,
        stage: 'retrieve',
        httpStatus: response.status,
      };
    const validation = validateMibContent(module, response.text);
    if (!validation.ok)
      return {
        status: 'not-found',
        module,
        sourceId: this.id,
        stage: 'validation',
        reason: `Validation failed: ${validation.message}`,
        responseExcerpt: response.text.slice(0, 240),
      };
    return {
      status: 'found',
      module,
      content: response.text,
      sourceId: this.id,
      location: url.toString(),
      moduleName: validation.moduleName,
      warnings: validation.warnings,
    };
  }

  /** Read one file picked in the browser. */
  async readFile(path: string, context: SourceFetchContext = {}): Promise<Uint8Array> {
    const headers = await buildHttpHeaders(this.config.auth, this.resolveSecret);
    const response = await this.http.fetch({
      url: this.resolvePath(path).toString(),
      headers,
      timeoutMs: TIMEOUT_MS,
      maxBytes: DEFAULT_MIB_MAX_BYTES,
      signal: context.signal,
    });
    if (!response.ok)
      throw new TransportError(
        `WebDAV download failed with HTTP ${response.status}`,
        httpStatusStage(response.status),
        response.status,
      );
    return new TextEncoder().encode(response.text);
  }

  async discover(evidence: string[], context: SourceFetchContext = {}): Promise<SourceCandidate[]> {
    const entries = await this.browse('', 1, context);
    return entries
      .filter((e) => e.kind === 'file' && evidence.some((name) => sameModule(e.name, name)))
      .map((e) => ({
        module: basename(e.name),
        sourceId: this.id,
        location: this.resolveHref(e.path).toString(),
      }));
  }

  private resolvePath(path: string): URL {
    if (!path || path === '/' || path === this.rootUrl.pathname) return new URL(this.rootUrl);
    if (path.includes('\\') || path.includes('\0'))
      throw new Error('WebDAV path contains forbidden characters');
    const decoded = decodeRepeated(path);
    if (decoded.split('/').some((part) => part === '..'))
      throw new Error('WebDAV path traversal is not allowed');
    return this.resolveHref(path);
  }

  private resolveHref(href: string): URL {
    const url = new URL(href, this.rootUrl);
    if (url.origin !== this.rootUrl.origin)
      throw new Error('WebDAV href escapes the configured origin');
    // Compare both sides decoded: the root is percent-encoded by the URL parser.
    const decodedPath = decodePath(url.pathname);
    const rootPath = decodePath(this.rootUrl.pathname);
    if (
      decodedPath.split('/').some((part) => part === '..') ||
      !withSlash(decodedPath).startsWith(rootPath)
    )
      throw new Error('WebDAV href escapes the configured root');
    return url;
  }

  private notFound(module: string, response: HttpResponse): SourceFetchResult {
    const retryAfterMs = parseRetryAfterMs(response.headers);
    return {
      status: 'not-found',
      module,
      sourceId: this.id,
      httpStatus: response.status,
      ...(retryAfterMs === undefined ? {} : { retryAfterMs }),
      reason: `HTTP ${response.status}`,
    };
  }
}

function textProperty(body: string, name: string): string | undefined {
  const match = body.match(
    new RegExp(`<([A-Za-z_][\\w.-]*:)?${name}\\b[^>]*>([\\s\\S]*?)</\\1${name}\\s*>`, 'i'),
  );
  return match?.[2] ? decodeXmlText(match[2].replace(/<[^>]*>/g, '').trim()) : undefined;
}

function decodeXmlText(value: string): string {
  return value.replace(/&(?:#\d+|#x[\da-f]+|[A-Za-z][\w.-]*);/gi, (entity) => {
    const numeric = /^&#(x?)([\da-f]+);$/i.exec(entity);
    const decoded = numeric
      ? characterReference(Number.parseInt(numeric[2]!, numeric[1] ? 16 : 10))
      : (
          { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" } as Record<
            string,
            string
          >
        )[entity.toLowerCase()];
    if (decoded === undefined)
      throw new Error('WebDAV XML contains an unsupported entity reference');
    return decoded;
  });
}

function hasElement(value: string, name: string): boolean {
  return new RegExp(`<([A-Za-z_][\\w.-]*:)?${name}\\b`, 'i').test(value);
}

function resolveRoot(baseUrl: string, root: string): URL {
  const base = new URL(baseUrl);
  const url = new URL(root || './', base.toString().endsWith('/') ? base : `${base}/`);
  if (url.origin !== base.origin) throw new Error('WebDAV root must use the base URL origin');
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url;
}

function decodeRepeated(value: string): string {
  let current = value;
  for (let i = 0; i < 3; i++) {
    const next = decodeURIComponent(current);
    if (next === current) return current;
    current = next;
  }
  return current;
}

function safeModuleName(value: string): boolean {
  const decoded = decodeRepeated(value);
  return !!value && !/[\\/\0]/.test(value) && !decoded.split('/').some((part) => part === '..');
}

function basename(value: string): string {
  const path = (value.split('?')[0] ?? value).replace(/\\/g, '/').replace(/\/+$/, '');
  return decodePath(path.slice(path.lastIndexOf('/') + 1));
}

/** Decode a path for comparison; a literal % that is not an escape stays as is. */
function decodePath(value: string): string {
  try {
    return decodeRepeated(value);
  } catch {
    return value;
  }
}

function withSlash(path: string): string {
  return path.endsWith('/') ? path : `${path}/`;
}

/** XML 1.0 characters only; anything else is rejected like an unknown entity. */
function characterReference(code: number): string | undefined {
  const allowed =
    code === 0x9 ||
    code === 0xa ||
    code === 0xd ||
    (code >= 0x20 && code <= 0xd7ff) ||
    (code >= 0xe000 && code <= 0xfffd) ||
    (code >= 0x10000 && code <= 0x10ffff);
  return allowed ? String.fromCodePoint(code) : undefined;
}

function sameModule(name: string, module: string): boolean {
  return name.replace(/\.(?:txt|mib|my)$/i, '').toLowerCase() === module.toLowerCase();
}
