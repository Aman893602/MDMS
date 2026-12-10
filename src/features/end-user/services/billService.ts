
import API from "../../../services/http";
import { onlyOwnedBy } from "./ownership";

export interface Bill {
  id: string;
  userId: string;
  meterId: string;
  month: string;
  amount: number;
  dueDate: string;
  status: "Pending" | "Paid" | "Overdue";
  // Stored on every bill in db.json
  monthKey?: string;
  units?: number;
  zoneId?: string;
  tariffCategory?: string;
  generatedDate?: string;
  // Charge breakdown (npm run prepare:bill-charges). Legacy bills store null:
  // their historical breakdown is unavailable, which is not the same as 0.
  tariffType?: "legacy" | "official";
  energyCharge?: number | null;
  fixedCharge?: number | null;
  tax?: number | null;
  lateFee?: number | null;
}

export interface BillQuery {
  userId: string;
  page?: number;
  limit?: number;
  status?: "All" | "Pending" | "Paid" | "Overdue";
  search?: string;
  sortBy?: "dueDate" | "amount";
  sortOrder?: "asc" | "desc";
}

export interface PaginatedBills {
  first: number | null;
  prev: number | null;
  next: number | null;
  last: number;
  pages: number;
  items: number;
  data: Bill[];
}

// Existing Phase 1 function - retained for compatibility.
export const getUserBills = async (
  userId: string
): Promise<Bill[]> => {
  const response = await API.get<Bill[]>("/bills", {
    params: { userId },
  });

  return onlyOwnedBy(response.data, userId);
};

// Convert YYYY-MM and abbreviated month searches
// into the format stored in db.json.
const normalizeMonthSearch = (search: string): string | null => {
  const value = search.trim();

  const yearMonthMatch = value.match(
    /^(\d{4})-(0[1-9]|1[0-2])$/
  );

  const monthNames = [
    "January", "February", "March", "April",
    "May", "June", "July", "August",
    "September", "October", "November", "December",
  ];

  if (yearMonthMatch) {
    const year = yearMonthMatch[1];
    const monthIndex = Number(yearMonthMatch[2]) - 1;

    return `${monthNames[monthIndex]} ${year}`;
  }

  const lowerValue = value.toLowerCase();

  const monthIndex = monthNames.findIndex(
    (month) =>
      month.toLowerCase().startsWith(lowerValue) ||
      lowerValue.startsWith(month.toLowerCase().slice(0, 3))
  );

  if (monthIndex !== -1) {
    const yearMatch = value.match(/\d{4}/);
    return yearMatch
      ? `${monthNames[monthIndex]} ${yearMatch[0]}`
      : monthNames[monthIndex];
  }

  // A year-only search, such as 2026.
  if (/^\d{4}$/.test(value)) {
    return value;
  }

  return null;
};

// Phase 2 - server-side filtering, sorting and pagination.
export const getUserBillsPage = async (
  query: BillQuery
): Promise<PaginatedBills> => {
  const {
    userId,
    page = 1,
    limit = 5,
    status = "All",
    search = "",
    sortBy = "dueDate",
    sortOrder = "desc",
  } = query;

  const params: Record<string, string | number> = {
    userId,
    _page: page,
    _per_page: limit,
    _sort: sortOrder === "desc" ? `-${sortBy}` : sortBy,
  };

  if (status !== "All") {
    params.status = status;
  }

  const searchValue = search.trim();

  if (searchValue) {
    const normalizedMonth = normalizeMonthSearch(searchValue);

    if (normalizedMonth) {
      // Search by Billing Month.
      params["month:contains"] = normalizedMonth;
    } else {
      // Search by Bill ID.
      params["id:contains"] = searchValue;
    }
  }

  const response = await API.get<PaginatedBills>("/bills", {
    params,
  });

  return {
    ...response.data,
    data: onlyOwnedBy(response.data.data ?? [], userId),
  };
};
