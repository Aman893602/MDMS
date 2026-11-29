export interface Zone {
  id: string;
  name: string;
  code: string;
  location: string;
  adminId: string;
  status: "Active" | "Inactive";
  totalMeters: number;
  totalCustomers: number;
}