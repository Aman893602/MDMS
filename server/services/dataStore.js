export const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
export const path = (collection, id) => `/${collection}/${encodeURIComponent(id)}`;
export async function db(url, method = 'GET', body) {
  const response = await fetch(`${process.env.DB_URL || 'http://localhost:3000'}${url}`, {
    method, headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000),
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) fail(response.status === 404 ? 'Record not found.' : 'The database is unavailable. Please retry.', response.status === 404 ? 404 : 502);
  return response.status === 204 ? null : response.json();
}
export const list = (collection, query = {}) => db(`/${collection}?${new URLSearchParams(query)}`);
