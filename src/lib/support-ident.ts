export const SUPPORT_LOGIN = "suportetdef";

export function isSupportLogin(email: string) {
  return email.trim().toLowerCase() === SUPPORT_LOGIN;
}
