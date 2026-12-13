import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import PublicSiteLayout from '../components/PublicSiteLayout.jsx'
import MyAccountPage from '../pages/MyAccountPage.jsx'
import AboutPage from '../pages/AboutPage.jsx'
import FacilitiesPage from '../pages/FacilitiesPage.jsx'
import HomePage from '../pages/HomePage.jsx'
import MaintenancePage from '../pages/MaintenancePage.jsx'
import RoomsPage from '../pages/RoomsPage.jsx'
import RoomDetailsPage from '../pages/RoomDetailsPage.jsx'
import LoginPage from '../pages/LoginPage.jsx'
import ForgotPasswordPage from '../pages/ForgotPasswordPage.jsx'
import ResetPasswordPage from '../pages/ResetPasswordPage.jsx'
import CheckoutPage from '../pages/CheckoutPage.jsx'
import InvoicePage from '../pages/InvoicePage.jsx'
import RegisterPage from '../pages/RegisterPage.jsx'
import LogoutPage from '../pages/LogoutPage.jsx'
import NotFoundPage from '../pages/NotFoundPage.jsx'
import { CustomerComponentPreviewPage } from '../pages/ComponentPreviewPage.jsx'
import AdminDashboardPage from '../admin/AdminDashboardPage.jsx'
import AdminRoomsPage from '../admin/AdminRoomsPage.jsx'
import AdminBookingsPage, { AdminBookingDetailPage, AdminInvoicePage } from '../admin/AdminBookingsPage.jsx'
import AdminCustomersPage, { AdminCustomerDetailPage } from '../admin/AdminCustomersPage.jsx'
import AdminStaffPage, { AdminStaffDetailPage } from '../admin/AdminStaffPage.jsx'
import AdminReviewsPage from '../admin/AdminReviewsPage.jsx'
import AdminReportsPage from '../admin/AdminReportsPage.jsx'
import AdminSettingsPage from '../admin/AdminSettingsPage.jsx'
import { AdminSessionRoutes, ProtectedAdminRoutes } from '../admin/AdminRoutes.jsx'


export default function AppRoutes() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route element={<PublicSiteLayout />}>
          <Route index element={<HomePage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="facilities" element={<FacilitiesPage />} />
          <Route path="rooms" element={<RoomsPage />} />
          <Route path="rooms/:roomId" element={<RoomDetailsPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="logout" element={<LogoutPage />} />
          <Route path="my-bookings" element={<MyAccountPage bookingsOnly />} />
          <Route path="account" element={<MyAccountPage />} />
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="invoice/:bookingId" element={<InvoicePage />} />
        </Route>
        <Route path="maintenance" element={<MaintenancePage />} />
        <Route path="/__preview" element={<CustomerComponentPreviewPage />} />
        <Route path="/__preview/admin" element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="admin" element={<AdminSessionRoutes />}>
          <Route path="login" element={<Navigate to="/login" replace />} />
          <Route element={<ProtectedAdminRoutes />}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboardPage />} />
            <Route path="rooms" element={<AdminRoomsPage />} />
            <Route path="bookings" element={<AdminBookingsPage />} />
            <Route path="bookings/:id" element={<AdminBookingDetailPage />} />
            <Route path="bookings/:id/invoice" element={<AdminInvoicePage />} />
            <Route path="customers" element={<AdminCustomersPage />} />
            <Route path="customers/:id" element={<AdminCustomerDetailPage />} />
            <Route path="staff" element={<AdminStaffPage />} />
            <Route path="staff/:id" element={<AdminStaffDetailPage />} />
            <Route path="reviews" element={<AdminReviewsPage />} />
            <Route path="reports" element={<AdminReportsPage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
            <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}
