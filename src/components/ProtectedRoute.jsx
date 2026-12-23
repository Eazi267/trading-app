import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { hasPermission } from '../config/adminTiers.js'

// Wrap any page in this to require login. Pass requireRole="admin"
// to also require a specific role. Pass requirePermission="finance"
// (etc, see config/adminTiers.js) to further gate by admin tier —
// this is what actually keeps a support_admin from reaching the
// Trading Console by typing the URL directly, since the sidebar
// hiding the link is only ever a convenience, not a real boundary.
export default function ProtectedRoute({ children, requireRole, requirePermission }) {
  const { currentUser, loading } = useAuth()
  const location = useLocation()

  // While the session-restore check (GET /api/auth/me) is still in
  // flight on first load, currentUser is legitimately null even for
  // someone who IS logged in — redirecting here would bounce a
  // returning user to /login for a split second on every refresh.
  if (loading) return null

  if (!currentUser) {
    return <Navigate to="/login" replace />
  }

  // House rule (server setting REQUIRE_ADMIN_2FA): admins without two-factor may only use Settings until they set it up.
  if (currentUser.twoFactorSetupRequired && location.pathname !== '/settings') {
    return <Navigate to="/settings" replace />
  }

  if (requireRole && currentUser.role !== requireRole) {
    return <Navigate to="/dashboard" replace />
  }

  // requirePermission can be one name or a list (any one of them is enough, e.g. the Support area).
  if (requirePermission && ![].concat(requirePermission).some((p) => hasPermission(currentUser, p))) {
    return <Navigate to="/dashboard" replace />
  }

  return children
}