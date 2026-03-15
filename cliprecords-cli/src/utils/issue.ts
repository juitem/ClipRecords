// ── ClipMeta ──────────────────────────────────────────────────────────────────

export interface ClipMeta {
  device: string
  content_type: 'text' | 'file'
  filename?: string      // only for file type
  content_size: number
  mime_type: string
  timestamp: string
}

// ── Encoding / decoding ───────────────────────────────────────────────────────

const META_START = '<!--cliprecord-meta'
const META_END = '-->'

/**
 * Build a comment body that contains an HTML-comment meta block followed by
 * the clipboard content.
 */
export function encodeBody(content: string, meta: ClipMeta): string {
  const lines = [
    META_START,
    `device: ${meta.device}`,
    `content_type: ${meta.content_type}`,
  ]

  if (meta.content_type === 'file' && meta.filename) {
    lines.push(`filename: ${meta.filename}`)
  }

  lines.push(
    `content_size: ${meta.content_size}`,
    `mime_type: ${meta.mime_type}`,
    `timestamp: ${meta.timestamp}`,
    META_END,
    content,
  )

  return lines.join('\n')
}

/**
 * Parse a comment body that was produced by `encodeBody`.
 * Returns `null` if the body does not match the expected format.
 */
export function decodeBody(body: string): { content: string; meta: ClipMeta } | null {
  if (!body) return null

  const metaRegex = /<!--cliprecord-meta\n([\s\S]*?)-->\n?([\s\S]*)/
  const match = body.match(metaRegex)
  if (!match) return null

  const metaBlock = match[1]
  const content = match[2]

  const parsed: Partial<ClipMeta> = {}

  for (const line of metaBlock.split('\n')) {
    const colonIdx = line.indexOf(':')
    if (colonIdx === -1) continue
    const key = line.slice(0, colonIdx).trim()
    const value = line.slice(colonIdx + 1).trim()

    switch (key) {
      case 'device':
        parsed.device = value
        break
      case 'content_type':
        if (value === 'text' || value === 'file') {
          parsed.content_type = value
        }
        break
      case 'filename':
        parsed.filename = value
        break
      case 'content_size':
        parsed.content_size = parseInt(value, 10)
        break
      case 'mime_type':
        parsed.mime_type = value
        break
      case 'timestamp':
        parsed.timestamp = value
        break
    }
  }

  if (
    !parsed.device ||
    !parsed.content_type ||
    parsed.content_size === undefined ||
    !parsed.mime_type ||
    !parsed.timestamp
  ) {
    return null
  }

  return { content, meta: parsed as ClipMeta }
}

// ── MIME type guessing ────────────────────────────────────────────────────────

const EXT_TO_MIME: Record<string, string> = {
  pdf:  'application/pdf',
  png:  'image/png',
  jpg:  'image/jpeg',
  jpeg: 'image/jpeg',
  gif:  'image/gif',
  webp: 'image/webp',
  svg:  'image/svg+xml',
  zip:  'application/zip',
  gz:   'application/gzip',
  tar:  'application/x-tar',
  txt:  'text/plain',
  md:   'text/markdown',
  json: 'application/json',
  csv:  'text/csv',
  html: 'text/html',
  htm:  'text/html',
  xml:  'application/xml',
  js:   'application/javascript',
  ts:   'application/typescript',
  mp4:  'video/mp4',
  mp3:  'audio/mpeg',
  wav:  'audio/wav',
  doc:  'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls:  'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt:  'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}

/**
 * Guess the MIME type from a filename's extension.
 * Returns 'application/octet-stream' for unknown extensions.
 */
export function guessMimeType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() ?? ''
  return EXT_TO_MIME[ext] ?? 'application/octet-stream'
}

// ── Formatting helpers ────────────────────────────────────────────────────────

/**
 * Collapse whitespace and truncate to `maxLen` characters for table display.
 */
export function previewContent(content: string, maxLen = 60): string {
  const single = content.replace(/\s+/g, ' ').trim()
  if (single.length <= maxLen) return single
  return single.slice(0, maxLen - 3) + '...'
}
