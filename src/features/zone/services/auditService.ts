import API from "../../../services/http";

export interface ZoneAuditInput {
  actorId: string;
  actorName: string;
  actorRole: "ZoneAdmin";
  action: "CREATE" | "UPDATE" | "ACTIVATE" | "DEACTIVATE" | "IMPORT" | "EXPORT" | "ACKNOWLEDGE" | "RESOLVE";
  resourceType: "Meter" | "Alert" | "ZoneSettings";
  resourceId: string;
  zoneId: string;
  details: string;
}

export async function createZoneAuditLog(input: ZoneAuditInput) {
  const log = {
    id: `AL-${Date.now()}`,
    actorId: input.actorId,
    actorRole: input.actorRole,
    actorName: input.actorName,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    timestamp: new Date().toISOString(),
    result: "Success",
    details: `${input.zoneId}: ${input.details}`,
  };
  return API.post("/auditLogs", log);
}
