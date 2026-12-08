import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_FILES: Record<string, { contentType: string; isAttachment: boolean; cacheControl: string }> = {
  'NovaCare-Patient.apk': {
    contentType: 'application/vnd.android.package-archive',
    isAttachment: true,
    cacheControl: 'public, max-age=300',
  },
  'NovaCare-Doctor.apk': {
    contentType: 'application/vnd.android.package-archive',
    isAttachment: true,
    cacheControl: 'public, max-age=300',
  },
  'release-meta.json': {
    contentType: 'application/json; charset=utf-8',
    isAttachment: false,
    cacheControl: 'no-store',
  },
};

function resolveDownloadPath(filename: string): string | null {
  const candidates = [
    path.join(process.cwd(), 'downloads', filename),
    path.join('/app/downloads', filename),
    path.resolve(process.cwd(), '..', 'downloads', filename),
  ];

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    } catch {
      // Try next candidate path
    }
  }
  return null;
}

function buildHeaders(
  filename: string,
  sizeBytes: number,
  meta: { contentType: string; isAttachment: boolean; cacheControl: string },
): Headers {
  const headers = new Headers();
  headers.set('Content-Type', meta.contentType);
  headers.set('Content-Length', String(sizeBytes));
  headers.set('Cache-Control', meta.cacheControl);
  headers.set('X-Content-Type-Options', 'nosniff');
  if (meta.isAttachment) {
    headers.set('Content-Disposition', `attachment; filename="${filename}"`);
  }
  return headers;
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ filename: string }> },
) {
  const { filename } = await context.params;
  const meta = ALLOWED_FILES[filename];

  if (!meta) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 });
  }

  const filePath = resolveDownloadPath(filename);
  if (!filePath) {
    return NextResponse.json(
      { error: 'File is not published on server yet' },
      { status: 404 },
    );
  }

  const stat = fs.statSync(filePath);
  const headers = buildHeaders(filename, stat.size, meta);

  if (filename.endsWith('.json')) {
    const content = fs.readFileSync(filePath, 'utf-8');
    return new NextResponse(content, { status: 200, headers });
  }

  const nodeStream = fs.createReadStream(filePath);
  const webStream = Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
  return new NextResponse(webStream, { status: 200, headers });
}

export async function HEAD(
  _request: NextRequest,
  context: { params: Promise<{ filename: string }> },
) {
  const { filename } = await context.params;
  const meta = ALLOWED_FILES[filename];

  if (!meta) {
    return new NextResponse(null, { status: 404 });
  }

  const filePath = resolveDownloadPath(filename);
  if (!filePath) {
    return new NextResponse(null, { status: 404 });
  }

  const stat = fs.statSync(filePath);
  const headers = buildHeaders(filename, stat.size, meta);
  return new NextResponse(null, { status: 200, headers });
}
