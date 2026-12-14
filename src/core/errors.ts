/**
 * Errors raised by the core library. Every format violation (magic, length,
 * bounds) is reported as a GrapevineFormatError naming the structure and, where
 * known, the byte offset (SPEC R2). Nothing in the core silently truncates.
 */
export class GrapevineFormatError extends Error {
  /** What was being parsed, e.g. "GART section 2 entry 42 / LOCL". */
  readonly where: string;
  /** Byte offset within the structure being parsed, when meaningful. */
  readonly offset: number | undefined;

  constructor(where: string, message: string, offset?: number) {
    super(`${where}: ${message}${offset !== undefined ? ` (at offset ${offset})` : ''}`);
    this.name = 'GrapevineFormatError';
    this.where = where;
    this.offset = offset;
  }
}

/** Raised when an issue cannot be assembled from the disks supplied. */
export class GrapevineIssueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GrapevineIssueError';
  }
}
