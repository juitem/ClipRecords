export interface ClipMeta {
  device: string
  content_type: 'text' | 'file'
  filename?: string
  content_size: number
  mime_type: string
  timestamp?: string
}

const META_START = '<!--cliprecord-meta'
const META_END = '-->'

export function encodeBody(content: string, meta: ClipMeta): string {
  const lines = [
    META_START,
    `device: ${meta.device}`,
    `content_type: ${meta.content_type}`,
  ]
  if (meta.filename) {
    lines.push(`filename: ${meta.filename}`)
  }
  lines.push(`content_size: ${meta.content_size}`)
  lines.push(`mime_type: ${meta.mime_type}`)
  if (meta.timestamp) {
    lines.push(`timestamp: ${meta.timestamp}`)
  }
  lines.push(META_END)
  return `${lines.join('\n')}\n${content}`
}

export function decodeBody(body: string): { content: string; meta: ClipMeta } | null {
  if (!body) {
    return null
  }

  const metaStartIdx = body.indexOf(META_START)
  const metaEndIdx = body.indexOf(META_END)

  if (metaStartIdx === -1 || metaEndIdx === -1) {
    // No meta block — treat entire body as content with default meta
    return {
      content: body,
      meta: {
        device: 'unknown',
        content_type: 'text',
        content_size: body.length,
        mime_type: 'text/plain',
      },
    }
  }

  const metaBlock = body.slice(metaStartIdx + META_START.length, metaEndIdx).trim()
  const content = body.slice(metaEndIdx + META_END.length).trimStart()

  const meta: Partial<ClipMeta> = {
    device: 'unknown',
    content_type: 'text',
    content_size: 0,
    mime_type: 'text/plain',
  }

  for (const line of metaBlock.split('\n')) {
    const colonIdx = line.indexOf(':')
    if (colonIdx === -1) continue
    const key = line.slice(0, colonIdx).trim()
    const value = line.slice(colonIdx + 1).trim()

    switch (key) {
      case 'device':
        meta.device = value
        break
      case 'content_type':
        if (value === 'text' || value === 'file') {
          meta.content_type = value
        }
        break
      case 'filename':
        meta.filename = value
        break
      case 'content_size':
        meta.content_size = parseInt(value, 10) || 0
        break
      case 'mime_type':
        meta.mime_type = value
        break
      case 'timestamp':
        meta.timestamp = value
        break
    }
  }

  return {
    content,
    meta: meta as ClipMeta,
  }
}

export function formatDate(iso: string): string {
  try {
    const date = new Date(iso)
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    const hours = String(date.getHours()).padStart(2, '0')
    const minutes = String(date.getMinutes()).padStart(2, '0')
    return `${year}-${month}-${day} ${hours}:${minutes}`
  } catch {
    return iso
  }
}

export function todayString(): string {
  return new Date().toISOString().split('T')[0]
}

export function parseRepoUrl(repoUrl: string): { owner: string; repo: string } {
  const trimmed = repoUrl.trim()

  // git@github.com:owner/repo(.git)
  const sshMatch = trimmed.match(/^git@github\.com:([^/]+)\/([^/]+?)(?:\.git)?$/)
  if (sshMatch) {
    return { owner: sshMatch[1], repo: sshMatch[2] }
  }

  // https://github.com/owner/repo(.git)
  const httpsMatch = trimmed.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/)
  if (httpsMatch) {
    return { owner: httpsMatch[1], repo: httpsMatch[2] }
  }

  // owner/repo shorthand
  const shortMatch = trimmed.match(/^([^/]+)\/([^/]+?)(?:\.git)?$/)
  if (shortMatch) {
    return { owner: shortMatch[1], repo: shortMatch[2] }
  }

  throw new Error(`Cannot parse repository URL: "${repoUrl}"`)
}

export function guessMimeType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() ?? ''
  const map: Record<string, string> = {
    txt: 'text/plain',
    md: 'text/markdown',
    html: 'text/html',
    htm: 'text/html',
    css: 'text/css',
    js: 'application/javascript',
    ts: 'application/typescript',
    json: 'application/json',
    xml: 'application/xml',
    csv: 'text/csv',
    pdf: 'application/pdf',
    zip: 'application/zip',
    tar: 'application/x-tar',
    gz: 'application/gzip',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    svg: 'image/svg+xml',
    webp: 'image/webp',
    mp3: 'audio/mpeg',
    mp4: 'video/mp4',
    wav: 'audio/wav',
    sh: 'application/x-sh',
    py: 'text/x-python',
    rb: 'text/x-ruby',
    java: 'text/x-java-source',
    c: 'text/x-c',
    cpp: 'text/x-c++',
    h: 'text/x-c',
    go: 'text/x-go',
    rs: 'text/x-rust',
    yaml: 'application/yaml',
    yml: 'application/yaml',
    toml: 'application/toml',
    ini: 'text/plain',
    log: 'text/plain',
    diff: 'text/x-diff',
    patch: 'text/x-patch',
  }
  return map[ext] ?? 'application/octet-stream'
}
