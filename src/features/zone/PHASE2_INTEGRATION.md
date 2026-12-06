# Zone Admin Phase 2 integration points

The repository currently has a demo role selector and a selectable zone, but no authenticated session, protected route, credentials-email sender, profile update API, or shared audit-write service. The Zone Admin screens implement their independent Phase 2 behavior and use the selected zone ID in API filters. JSON Server is a learning/demo API and does not enforce authorization.

When the shared auth work is available, expose a session contract equivalent to:

```ts
interface AuthenticatedSession {
  userId: string;
  role: "ZoneAdmin";
  zoneId: string;
}
```

`ZoneAdminContext` should then receive that `zoneId` from the shared session, and the shared route guard should protect `/zone/*` for `ZoneAdmin`. The existing demo zone picker should be disabled for an authenticated session.

The customer create flow needs the team's shared credentials-email operation (recipient/customer ID and a one-time credential or setup link). Do not send credentials until that operation exists. Profile edits and password changes belong in the existing shared profile service once it exposes persisted update methods and current-password verification.

The Zone Admin header notification control is feature-owned and persists read state through `/notifications`. When the shared notification component becomes available, replace the portal mount in `ZoneAdminLayout` with that component's documented integration point. The existing audit-log collection is read-only in the Enterprise service; Zone Admin write operations need the team's shared audit-write service when provided.
