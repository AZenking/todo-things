/** A detected web link inside task notes (PRD R01: 备注支持换行及打开网页链接). */
export interface NoteLink {
  url: string
  /** Index of the first character of the match inside the note. */
  start: number
  /** Index one past the last character of the match. */
  end: number
}

/**
 * Finds http(s) links in note text. Only absolute web URLs become links — relative
 * schemes (ftp:, javascript:, mailto:, bare domains) stay plain text, so notes never
 * produce non-web or unsafe navigation targets. Trailing sentence punctuation is not
 * part of the URL.
 */
export function extractNoteLinks(note: string): NoteLink[] {
  const links: NoteLink[] = []
  const pattern = /https?:\/\/[^\s<>"'）)\]}，。；！？]+/g
  for (const match of note.matchAll(pattern)) {
    let url = match[0]
    let end = (match.index ?? 0) + url.length
    while (/[.,;:!?)\]}>」'"]$/.test(url)) {
      url = url.slice(0, -1)
      end -= 1
    }
    if (url.length > 8) {
      links.push({ url, start: match.index ?? 0, end })
    }
  }
  return links
}

export interface NoteSegment {
  text: string
  /** Present when the segment renders as a link. */
  url?: string
}

/** Splits note text into plain/link segments for rendering (links keep their text). */
export function splitNoteSegments(note: string): NoteSegment[] {
  const segments: NoteSegment[] = []
  let cursor = 0
  for (const link of extractNoteLinks(note)) {
    if (link.start > cursor) segments.push({ text: note.slice(cursor, link.start) })
    segments.push({ text: note.slice(link.start, link.end), url: link.url })
    cursor = link.end
  }
  if (cursor < note.length) segments.push({ text: note.slice(cursor) })
  return segments
}
