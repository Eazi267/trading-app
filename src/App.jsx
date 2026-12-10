import { lazy, Suspense } from 'react'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuditProvider } from './context/AuditContext.jsx'
import { EmailProvider } from './context/EmailContext.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { NotificationProvider } from './context/NotificationContext.jsx'
import { SupportProvider } from './context/SupportContext.jsx'
import { AppProvider } from './context/AppContext.jsx'
import { SettingsProvider } from './context/SettingsContext.jsx'
import { LanguageProvider } from './context/LanguageContext.jsx'
import LanguagePrompt from './components/LanguagePrompt.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import Login from './pages/Login.jsx'
import Signup from './pages/Signup.jsx'
import ForgotPassword from './pages/ForgotPassword.jsx'
import VerifyEmail from './pages/VerifyEmail.jsx'
import Home from './pages/Home.jsx'
const AboutUs = lazy(() => import('./pages/AboutUs.jsx'))
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy.jsx'))
const Help = lazy(() => import('./pages/Help.jsx'))
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'))
const Markets = lazy(() => import('./pages/Markets.jsx'))
const Analytics = lazy(() => import('./pages/Analytics.jsx'))
const Balance = lazy(() => import('./pages/Balance.jsx'))
const Sessions = lazy(() => import('./pages/Sessions.jsx'))
const Transactions = lazy(() => import('./pages/Transactions.jsx'))
const Referral = lazy(() => import('./pages/Referral.jsx'))
const Settings = lazy(() => import('./pages/Settings.jsx'))
const KycVerification = lazy(() => import('./pages/KycVerification.jsx'))
const Support = lazy(() => import('./pages/Support.jsx'))
const AdminUsers = lazy(() => import('./pages/AdminUsers.jsx'))
const AdminAccounts = lazy(() => import('./pages/AdminAccounts.jsx'))
const AdminUserDetail = lazy(() => import('./pages/AdminUserDetail.jsx'))
const AdminScenario = lazy(() => import('./pages/AdminScenario.jsx'))
const AdminTrading = lazy(() => import('./pages/AdminTrading.jsx'))
const AdminReferralCampaigns = lazy(() => import('./pages/AdminReferralCampaigns.jsx'))
const AdminReferralNetwork = lazy(() => import('./pages/AdminReferralNetwork.jsx'))
const AdminGenerateClients = lazy(() => import('./pages/AdminGenerateClients.jsx'))
const AdminBroadcast = lazy(() => import('./pages/AdminBroadcast.jsx'))
const AdminBusinessSettings = lazy(() => import('./pages/AdminBusinessSettings.jsx'))
const AdminAuditLog = lazy(() => import('./pages/AdminAuditLog.jsx'))
const AdminCases = lazy(() => import('./pages/AdminCases.jsx'))
const AdminEmailOutbox = lazy(() => import('./pages/AdminEmailOutbox.jsx'))
const AdminSupportInbox = lazy(() => import('./pages/AdminSupportInbox.jsx'))
const Terms = lazy(() => import('./pages/Terms.jsx'))
const CookiePolicy = lazy(() => import('./pages/CookiePolicy.jsx'))
import CookieConsent from './components/CookieConsent.jsx'
import OtpHost from './components/OtpHost.jsx'
const Notifications = lazy(() => import('./pages/Notifications.jsx'))
const TransactionHistory = lazy(() => import('./pages/TransactionHistory.jsx'))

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
          <OtpHost />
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
            <Route path="/referral" element={<ProtectedRoute><Referral /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
            <Route path="/kyc" element={<ProtectedRoute><KycVerification /></ProtectedRoute>} />
            <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
            <Route path="/transaction-history" element={<ProtectedRoute><TransactionHistory /></ProtectedRoute>} />
            <Route path="/statement" element={<Navigate to="/dashboard" replace />} />
            <Route path="/admin/users" element={<ProtectedRoute requireRole="admin"><AdminUsers /></ProtectedRoute>} />
            <Route path="/admin/users/:id" element={<ProtectedRoute requireRole="admin"><AdminUserDetail /></ProtectedRoute>} />
            <Route path="/admin/accounts" element={<ProtectedRoute requireRole="admin" requirePermission="manageAdmins"><AdminAccounts /></ProtectedRoute>} />
            <Route path="/admin/scenario" element={<ProtectedRoute requireRole="admin" requirePermission="manageSettings"><AdminScenario /></ProtectedRoute>} />
            <Route path="/admin/trading" element={<ProtectedRoute requireRole="admin" requirePermission="trade"><AdminTrading /></ProtectedRoute>} />
            <Route path="/admin/referral-network" element={<ProtectedRoute requireRole="admin" requirePermission="manageSettings"><AdminReferralNetwork /></ProtectedRoute>} />
            <Route path="/admin/referral-campaigns" element={<ProtectedRoute requireRole="admin" requirePermission="manageSettings"><AdminReferralCampaigns /></ProtectedRoute>} />
            <Route path="/admin/generate-clients" element={<ProtectedRoute requireRole="admin" requirePermission="manageSettings"><AdminGenerateClients /></ProtectedRoute>} />
            <Route path="/admin/broadcast" element={<ProtectedRoute requireRole="admin" requirePermission="support"><AdminBroadcast /></ProtectedRoute>} />
            <Route path="/admin/business-settings" element={<ProtectedRoute requireRole="admin" requirePermission="manageSettings"><AdminBusinessSettings /></ProtectedRoute>} />
            <Route path="/admin/cases" element={<ProtectedRoute requireRole="admin" requirePermission="resolve"><AdminCases /></ProtectedRoute>} />
            <Route path="/admin/audit-log" element={<ProtectedRoute requireRole="admin"><AdminAuditLog /></ProtectedRoute>} />
            <Route path="/admin/email-outbox" element={<ProtectedRoute requireRole="admin" requirePermission="manageSettings"><AdminEmailOutbox /></ProtectedRoute>} />
            <Route path="/admin/support" element={<ProtectedRoute requireRole="admin" requirePermission="support"><AdminSupportInbox /></ProtectedRoute>} />
            <Route path="/support" element={<ProtectedRoute><Support /></ProtectedRoute>} />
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