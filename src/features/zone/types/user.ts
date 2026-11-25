export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: "Customer" | "ZoneAdmin";
  zoneId: string;
  meterIds: string[];
  address?: string;
  status: "Active" | "Inactive";
}
