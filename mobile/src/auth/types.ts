export type UserStatus = "pending" | "active" | "rejected";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  status: UserStatus;
  isAdmin: boolean;
  isManagement: boolean;
  collaboratorId: string | null;
};
