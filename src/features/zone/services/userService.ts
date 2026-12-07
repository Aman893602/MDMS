import API from "../../../services/http";
import type { User } from "../types/user";

export type CustomerInput = Pick<User, "name" | "email" | "phone" | "address" | "status">;

export const getUsersByZone = (zoneId: string) =>
  API.get<User[]>(`/users?zoneId=${zoneId}`);

export const getCustomersByZone = (zoneId: string) =>
  API.get<User[]>(`/users?zoneId=${zoneId}&role=Customer`);

export async function getCustomerByIdInZone(id: string, zoneId: string) {
  const response = await API.get<User[]>("/users", {
    params: { id, zoneId, role: "Customer" },
  });
  const customer = response.data[0];
  if (!customer) throw new Error("This customer does not belong to your zone.");
  return { ...response, data: customer };
}

export interface CustomerPage {
  data: User[];
  items: number;
  pages: number;
}

export const getCustomerPageByZone = (zoneId: string, options: {
  page: number;
  perPage: number;
  search: string;
  status: string;
  sort: string;
}) => {
  const where: Record<string, unknown> = { zoneId: { eq: zoneId }, role: { eq: "Customer" } };
  if (options.status) where.status = { eq: options.status };
  if (options.search.trim()) {
    const term = options.search.trim();
    where.or = ["name", "email", "phone", "id"].map((field) => ({ [field]: { contains: term } }));
  }
  return API.get<CustomerPage>("/users", {
    params: {
      _where: JSON.stringify(where),
      _page: options.page,
      _per_page: options.perPage,
      _sort: options.sort || "name",
    },
  });
};

export async function saveZoneCustomer(zoneId: string, input: CustomerInput, customerId?: string) {
  const email = input.email.trim().toLowerCase();
  const [emailResponse, zoneCustomers] = await Promise.all([
    API.get<User[]>("/users", { params: { email } }),
    API.get<User[]>("/users", { params: { zoneId, role: "Customer" } }),
  ]);
  const duplicateEmail = emailResponse.data.some((user) => user.id !== customerId);
  if (duplicateEmail) throw new Error("That email address is already registered.");
  const existing = customerId ? (await getCustomerByIdInZone(customerId, zoneId)).data : undefined;
  const payload: User = {
    id: customerId ?? nextCustomerId(zoneId, zoneCustomers.data),
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    phone: input.phone.trim(),
    role: "Customer",
    zoneId,
    meterIds: existing?.meterIds ?? [],
    address: input.address?.trim() ?? "",
    status: input.status,
  };
  return customerId
    ? API.patch<User>(`/users/${encodeURIComponent(customerId)}`, payload)
    : API.post<User>("/users", payload);
}

function nextCustomerId(zoneId: string, users: User[]) {
  const prefix = `C-${zoneId}-`;
  const max = users.reduce((highest, user) => {
    const match = user.id.startsWith(prefix) ? /^(\d+)$/.exec(user.id.slice(prefix.length)) : null;
    return Math.max(highest, match ? Number(match[1]) : 0);
  }, 0);
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

export async function updateCustomerStatus(zoneId: string, customerId: string, status: User["status"]) {
  await getCustomerByIdInZone(customerId, zoneId);
  return API.patch<User>(`/users/${encodeURIComponent(customerId)}`, { status });
}
