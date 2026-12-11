import type { AuthUser } from '../../features/auth/services/authService';
export async function recordActivity(actor: AuthUser, action: string, resourceType = 'Session', resourceId = actor.id, details = '', result = 'Success') {
  const response = await fetch(`${import.meta.env.VITE_AUTH_API_URL || 'http://localhost:4000'}/api/activity`, {
    method: 'POST', keepalive: true, signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/json', 'X-User-Id': actor.id },
    body: JSON.stringify({ action, resourceType, resourceId, details, result }),
  });
  if (!response.ok) throw new Error('Activity could not be recorded. Check the enterprise API.');
}
