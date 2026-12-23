import { lazy, Suspense } from 'react'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuditProvider } from './context/AuditContext.jsx'
import { EmailProvider } from './context/EmailContext.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { NotificationProvider } from './context/NotificationContext.jsx'
import { SupportProvider } from './context/SupportContext.jsx'
import { AppProvider } from './context/AppContext.jsx'
import { SettingsProvider } from './context/SettingsContext.jsx'
import PageMeta from './components/PageMeta.jsx'
import { LanguageProvider } from './context/LanguageContext.jsx'
import LanguagePrompt from './components/LanguagePrompt.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import { permissionFor } from './config/adminNav.js'
import Login from './pages/Login.jsx'
import Signup from './pages/Signup.jsx'
import ForgotPassword from './pages/ForgotPassword.jsx'
import VerifyEmail from './pages/VerifyEmail.jsx'
import Home from './pages/Home.jsx'
const AboutUs = lazy(() => import('./pages/AboutUs.jsx'))
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy.jsx'))
const Help = lazy(() => import('./pages/Help.jsx'))
const NotFound = lazy(() => import('./pages/NotFound.jsx'))
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'))
const Markets = lazy(() => import('./pages/Markets.jsx'))
const Analytics = lazy(() => import('./pages/Analytics.jsx'))
const Balance = lazy(() => import('./pages/Balance.jsx'))
const Sessions = lazy(() => import('./pages/Sessions.jsx'))
const Transactions = lazy(() => import('./pages/Transactions.jsx'))
const DepositProof = lazy(() => import('./pages/DepositProof.jsx'))
const Referral = lazy(() => import('./pages/Referral.jsx'))
const Settings = lazy(() => import('./pages/Settings.jsx'))
const KycVerification = lazy(() => import('./pages/KycVerification.jsx'))
const Support = lazy(() => import('./pages/Support.jsx'))
const AdminUsers = lazy(() => import('./pages/admin/clients/AdminUsers.jsx'))
const AdminAccounts = lazy(() => import('./pages/admin/system/AdminAccounts.jsx'))
const AdminUserDetail = lazy(() => import('./pages/admin/clients/AdminUserDetail.jsx'))
const AdminScenario = lazy(() => import('./pages/admin/trading/AdminScenario.jsx'))
const AdminTrading = lazy(() => import('./pages/admin/trading/AdminTrading.jsx'))
const AdminReferralCampaigns = lazy(() => import('./pages/admin/growth/AdminReferralCampaigns.jsx'))
const AdminReferralNetwork = lazy(() => import('./pages/admin/growth/AdminReferralNetwork.jsx'))
const AdminGenerateClients = lazy(() => import('./pages/admin/system/AdminGenerateClients.jsx'))
const AdminBusinessSettings = lazy(() => import('./pages/admin/system/AdminBusinessSettings.jsx'))
const AdminAuditLog = lazy(() => import('./pages/admin/system/AdminAuditLog.jsx'))
const AdminEmailOutbox = lazy(() => import('./pages/admin/system/AdminEmailOutbox.jsx'))
const SupportHub = lazy(() => import('./pages/admin/support/SupportHub.jsx'))
const Terms = lazy(() => import('./pages/Terms.jsx'))
const CookiePolicy = lazy(() => import('./pages/CookiePolicy.jsx'))
import CookieConsent from './components/CookieConsent.jsx'
import OtpHost from './components/OtpHost.jsx'
import UndoToastHost from './components/UndoToast.jsx'
const Notifications = lazy(() => import('./pages/Notifications.jsx'))
const TransactionHistory = lazy(() => import('./pages/TransactionHistory.jsx'))

// Every /admin page is wrapped the same way: signed in, an admin, and (if the page needs one) the right admin tier.
// The permission comes from config/adminNav.js, the same list the menu reads, so they cannot disagree.
function AdminPage({ path, children }) {
  return <ProtectedRoute requireRole="admin" requirePermission={permissionFor(path)}>{children}</ProtectedRoute>
}

// Old addresses (/admin/cases, /admin/broadcast) still work: they open the matching Support tab and keep any ?client= / ?case=.
function ToSupport({ tab }) {
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  params.set('tab', tab)
  return <Navigate to={`/admin/support?${params.toString()}`} replace />
}

export default function App() {
  return (
    <SettingsProvider>
      <LanguageProvider>
      <AuditProvider>
      <EmailProvider>
      <AuthProvider>
        <NotificationProvider>
          <SupportProvider>
          <AppProvider>
        <BrowserRouter>
          <PageMeta />
          <OtpHost />
          <UndoToastHost />
          <CookieConsent />
          <LanguagePrompt />
          <ErrorBoundary>
          <Suspense fallback={<div style={{ minHeight: '50vh', display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}>Loading…</div>}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/verify-email" element={<ProtectedRoute><VerifyEmail /></ProtectedRoute>} />
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<AboutUs />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/cookies" element={<CookiePolicy />} />
            <Route path="/help" element={<Help />} />
            <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
            <Route path="/markets" element={<ProtectedRoute><Markets /></ProtectedRoute>} />
            <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
            <Route path="/balance" element={<ProtectedRoute><Balance /></ProtectedRoute>} />
            <Route path="/sessions" element={<ProtectedRoute><Sessions /></ProtectedRoute>} />
            <Route path="/transactions" element={<ProtectedRoute><Transactions /></ProtectedRoute>} />
            <Route path="/deposit-proof/:id" element={<ProtectedRoute><DepositProof /></ProtectedRoute>} />
            <Route path="/referral" element={<ProtectedRoute><Referral /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
            <Route path="/kyc" element={<ProtectedRoute><KycVerification /></ProtectedRoute>} />
            <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
            <Route path="/transaction-history" element={<ProtectedRoute><TransactionHistory /></ProtectedRoute>} />
            <Route path="/statement" element={<Navigate to="/dashboard" replace />} />
            <Route path="/admin/users" element={<AdminPage path="/admin/users"><AdminUsers /></AdminPage>} />
            <Route path="/admin/users/:id" element={<AdminPage path="/admin/users/:id"><AdminUserDetail /></AdminPage>} />
            <Route path="/admin/accounts" element={<AdminPage path="/admin/accounts"><AdminAccounts /></AdminPage>} />
            <Route path="/admin/scenario" element={<AdminPage path="/admin/scenario"><AdminScenario /></AdminPage>} />
            <Route path="/admin/trading" element={<AdminPage path="/admin/trading"><AdminTrading /></AdminPage>} />
            <Route path="/admin/referral-network" element={<AdminPage path="/admin/referral-network"><AdminReferralNetwork /></AdminPage>} />
            <Route path="/admin/referral-campaigns" element={<AdminPage path="/admin/referral-campaigns"><AdminReferralCampaigns /></AdminPage>} />
            <Route path="/admin/generate-clients" element={<AdminPage path="/admin/generate-clients"><AdminGenerateClients /></AdminPage>} />
            <Route path="/admin/broadcast" element={<ToSupport tab="broadcast" />} />
            <Route path="/admin/business-settings" element={<AdminPage path="/admin/business-settings"><AdminBusinessSettings /></AdminPage>} />
            <Route path="/admin/cases" element={<ToSupport tab="fixes" />} />
            <Route path="/admin/audit-log" element={<AdminPage path="/admin/audit-log"><AdminAuditLog /></AdminPage>} />
            <Route path="/admin/email-outbox" element={<AdminPage path="/admin/email-outbox"><AdminEmailOutbox /></AdminPage>} />
            <Route path="/admin/support" element={<AdminPage path="/admin/support"><SupportHub /></AdminPage>} />
            <Route path="/support" element={<ProtectedRoute><Support /></ProtectedRoute>} />
            {/* "/admin" on its own has no page; send people to their dashboard (admins see the admin one there). */}
            <Route path="/admin" element={<Navigate to="/dashboard" replace />} />
            {/* Anything else that does not exist: a friendly page instead of a blank screen. Keep this LAST. */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
          </ErrorBoundary>
        </BrowserRouter>
        </AppProvider>
        </SupportProvider>
        </NotificationProvider>
      </AuthProvider>
      </EmailProvider>
      </AuditProvider>
      </LanguageProvider>
    </SettingsProvider>
  )
}