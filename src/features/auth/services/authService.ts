
import API from "../../../services/http";
import type { Role } from "../../../shared/layout/navigation";

interface DatabaseUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  zoneId?: string;
  zoneName?: string;
  status: string;
  password: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: Role;
  zoneId?: string;
  zoneName?: string;
  status: string;
}

function mapRole(role: string): Role {
  switch (role) {
    case "EnterpriseAdmin":
      return "enterprise";
    case "ZoneAdmin":
      return "zone";
    case "Customer":
      return "user";
    default:
      throw new Error("Invalid user role.");
  }
}

export async function loginUser(
  email: string,
  password: string
): Promise<AuthUser> {
  const normalizedEmail = email.trim().toLowerCase();

  const response = await API.get<DatabaseUser[]>("/users", {
    params: { email: normalizedEmail },
  });

  const user = response.data.find(
    (item) => item.email.toLowerCase() === normalizedEmail
  );

  if (!user) {
    throw new Error("No account found with this email address.");
  }

  if (user.status.toLowerCase() !== "active") {
    throw new Error(
      "Your account is deactivated. Please contact your administrator."
    );
  }

  if (user.password !== password) {
    throw new Error("Incorrect password. Please try again.");
  }

  if (user.zoneId && user.role !== 'EnterpriseAdmin') {
    const zone = await API.get<{ status: string }>(`/zones/${encodeURIComponent(user.zoneId)}`);
    if (zone.data.status !== 'Active') throw new Error('Your zone is deactivated. Please contact the enterprise administrator.');
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: mapRole(user.role),
    zoneId: user.zoneId,
    zoneName: user.zoneName,
    status: user.status,
  };
}
