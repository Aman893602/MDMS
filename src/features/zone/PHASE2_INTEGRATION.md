# Zone Admin Phase 2 integration points

The Zone Admin area uses the authenticated session's `zoneId` and `userId`. It loads only the zone record assigned to that user, and all Zone data requests include the session zone as an API filter. The Zone selector and Phase 1 role switcher are removed. JSON Server is a learning/demo API and does not enforce authorization, so these client-side filters are not a substitute for backend authorization.

The shared session contract is:

```ts
interface AuthenticatedSession {
  userId: string;
  role: "ZoneAdmin";
  zoneId: string;
}
```

`ZoneAdminContext` validates the session's zone against the zone's `adminId`, and the shared route guard protects `/zone/*` for the `zone` role.

The customer create flow needs the team's shared credentials-email operation (recipient/customer ID and a one-time credential or setup link). Do not send credentials until that operation exists. Profile edits and password changes belong in the existing shared profile service once it exposes persisted update methods and current-password verification.

The Zone Admin header notification control is feature-owned and persists read state through `/notifications`. When the shared notification component becomes available, replace the portal mount in `ZoneAdminLayout` with that component's documented integration point. The existing audit-log collection is read-only in the Enterprise service; Zone Admin write operations need the team's shared audit-write service when provided.
