export type SessionActor = {
  userId: string;
  displayName: string;
  identityVerified: boolean;
};

/**
 * Resolves the current actor for audit logging and evidence attribution.
 * Authentication is not configured in this local-first build, so unauthenticated
 * sessions are recorded as "Local user" with identityVerified = false.
 */
export function getSessionActor(req?: Request): SessionActor {
  const headerUserId = req?.headers.get("x-qrnm-user-id")?.trim();
  const headerUserName = req?.headers.get("x-qrnm-user-name")?.trim();
  if (headerUserId) {
    return {
      userId: headerUserId,
      displayName: headerUserName || headerUserId,
      identityVerified: true,
    };
  }
  return {
    userId: "local-user",
    displayName: "Local user",
    identityVerified: false,
  };
}
