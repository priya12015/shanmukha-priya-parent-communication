import {
	enforcePasswordChange,
	requireAuth,
	requireRole,
} from "../../../middleware/auth-middleware";

export function requireParentAuth() {
	return [requireAuth, enforcePasswordChange, requireRole(["PARENT"])];
}

export function requireStaffAuth() {
	return [requireAuth, enforcePasswordChange, requireRole(["TEACHER"])];
}
