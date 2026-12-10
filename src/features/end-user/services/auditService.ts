// End User audit entries.
//
// This is not a second audit system: entries go to the existing auditLogs
// collection with the same record shape the Zone Admin (createZoneAuditLog) and
// Enterprise (server tx.audit) modules write, so they appear on the Enterprise
// Audit Logs page unchanged.
//
// Auditing is best effort: a failed audit write never undoes or blocks the
// customer action it describes. The caller is told whether it was recorded.

import API from "../../../services/http";

export type AuditResult = "Success" | "Failed";

export interface EndUserAuditInput {
  actorId: string;
  actorName?: string;
  action: string;
  resourceType: string;
  resourceId: string;
  result: AuditResult;
  details: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorRole: string;
  actorName: string;
  action: string;
  resourceType: string;
  resourceId: string;
  timestamp: string;
  result: AuditResult;
  details: string;
}

const ROLE_NAMES: Record<string, string> = {
  user: "Customer",
  zone: "ZoneAdmin",
  enterprise: "EnterpriseAdmin",
};

interface StoredSession {
  id?: string;
  name?: string;
  role?: string;
}

const readSession = (): StoredSession => {
  try {
    return JSON.parse(localStorage.getItem("mdms.session") || "{}") as StoredSession;
  } catch {
    return {};
  }
};

const randomSuffix = () =>
  Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "0");

export function buildAuditEntry(
  input: EndUserAuditInput,
  now: Date = new Date()
): AuditLogEntry {
  const session = readSession();
  const sameActor = String(session.id ?? "") === String(input.actorId);

  return {
    id: `AL-EU-${now.getTime()}-${randomSuffix()}`,
    actorId: input.actorId,
    actorRole: (sameActor && session.role && ROLE_NAMES[session.role]) || "Customer",
    actorName: input.actorName || (sameActor ? session.name : undefined) || input.actorId,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    timestamp: now.toISOString(),
    result: input.result,
    details: input.details,
  };
}

/** Records the entry; returns false (never throws) when it could not be saved. */
export async function recordEndUserAudit(
  input: EndUserAuditInput,
  now: Date = new Date()
): Promise<boolean> {
  try {
    await API.post("/auditLogs", buildAuditEntry(input, now));
    return true;
  } catch (error) {
    console.error("Audit entry could not be saved:", error);
    return false;
  }
}
