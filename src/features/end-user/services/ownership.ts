// Client-side customer ownership guards for the End User module.
//
// IMPORTANT: these guards stop the End User screens from requesting or showing
// another customer's records, but they are NOT server-enforced security.
// JSON Server has no authentication and serves every collection to any caller,
// and the session is only stored in the browser. Server-side isolation requires
// an authenticated API (signed session/JWT) that is outside the End User module.

export class RecordNotFoundError extends Error {
  constructor(what = "Record") {
    super(`${what} not found.`);
    this.name = "RecordNotFoundError";
  }
}

interface Owned {
  userId?: string | null;
}

/**
 * Returns the record only if it belongs to the customer. Records owned by
 * someone else are reported as "not found" so their existence is not revealed.
 */
export function assertOwnedBy<T extends Owned>(
  record: T | null | undefined,
  userId: string,
  what = "Record"
): T {
  if (!record || !userId || String(record.userId) !== String(userId)) {
    throw new RecordNotFoundError(what);
  }

  return record;
}

/** Keeps only the records that belong to the customer. */
export function onlyOwnedBy<T extends Owned>(
  records: T[],
  userId: string
): T[] {
  return records.filter((record) => String(record.userId) === String(userId));
}
