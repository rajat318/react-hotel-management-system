import { BrowserRouter, Route, Routes } from 'react-router'
import PublicSiteLayout from '../components/PublicSiteLayout.jsx'
import CustomerPagePlaceholder from '../pages/CustomerPagePlaceholder.jsx'
import AboutPage from '../pages/AboutPage.jsx'
import FacilitiesPage from '../pages/FacilitiesPage.jsx'
import HomePage from '../pages/HomePage.jsx'
import MaintenancePage from '../pages/MaintenancePage.jsx'
import RoomsPage from '../pages/RoomsPage.jsx'
import RoomDetailsPage from '../pages/RoomDetailsPage.jsx'
import LoginPage from '../pages/LoginPage.jsx'
import CheckoutPage from '../pages/CheckoutPage.jsx'
import InvoicePage from '../pages/InvoicePage.jsx'
import RegisterPage from '../pages/RegisterPage.jsx'
import LogoutPage from '../pages/LogoutPage.jsx'
import NotFoundPage from '../pages/NotFoundPage.jsx'
import { AdminComponentPreviewPage, CustomerComponentPreviewPage } from '../pages/ComponentPreviewPage.jsx'

function Placeholder({ title }) {
  return <CustomerPagePlaceholder title={title} />
}

export default function AppRoutes() {
  return (
    <BrowserRouter basename={import.meta.env.DEV ? '/' : '/react-hotel-management-system/frontend/react/dist'}>
      <Routes>
        <Route element={<PublicSiteLayout />}>
          <Route index element={<HomePage />} />
          <Route path="about" element={<AboutPage />} />
          <Route path="facilities" element={<FacilitiesPage />} />
          <Route path="rooms" element={<RoomsPage />} />
          <Route path="rooms/:roomId" element={<RoomDetailsPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="logout" element={<LogoutPage />} />
          <Route path="account" element={<Placeholder title="My Account" />} />
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="invoice/:bookingId" element={<InvoicePage />} />
        </Route>
        <Route path="maintenance" element={<MaintenancePage />} />
        <Route path="/__preview" element={<CustomerComponentPreviewPage />} />
        <Route path="/__preview/admin" element={<AdminComponentPreviewPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}
