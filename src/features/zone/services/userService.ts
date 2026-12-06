import API from "../../../services/http";
import type { User } from "../types/user";

export type CustomerInput = Pick<User, "name" | "email" | "phone" | "address" | "status">;

export const getUsers = () => API.get<User[]>("/users");

export const getUserById = (id: string) =>
  API.get<User>(`/users/${id}`);

export const getUsersByZone = (zoneId: string) =>
  API.get<User[]>(`/users?zoneId=${zoneId}`);

export const getCustomersByZone = (zoneId: string) =>
  API.get<User[]>(`/users?zoneId=${zoneId}&role=Customer`);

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
  const response = await API.get<User[]>("/users");
  const duplicateEmail = response.data.some((user) =>
    user.email.trim().toLowerCase() === input.email.trim().toLowerCase()
    && user.id !== customerId,
  );
  if (duplicateEmail) throw new Error("That email address is already registered.");
  const existing = customerId ? response.data.find((user) => user.id === customerId) : undefined;
  if (customerId && (!existing || existing.role !== "Customer" || existing.zoneId !== zoneId)) {
    throw new Error("This customer does not belong to the selected zone.");
  }
  const payload: User = {
    id: customerId ?? nextCustomerId(response.data),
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

function nextCustomerId(users: User[]) {
  const max = users.reduce((highest, user) => {
    const match = /^C(\d+)$/.exec(user.id);
    return Math.max(highest, match ? Number(match[1]) : 0);
  }, 0);
  return `C${String(max + 1).padStart(4, "0")}`;
}

export async function updateCustomerStatus(zoneId: string, customerId: string, status: User["status"]) {
  const response = await API.get<User>(`/users/${encodeURIComponent(customerId)}`);
  if (response.data.role !== "Customer" || response.data.zoneId !== zoneId) {
    throw new Error("This customer does not belong to the selected zone.");
  }
  return API.patch<User>(`/users/${encodeURIComponent(customerId)}`, { status });
}
