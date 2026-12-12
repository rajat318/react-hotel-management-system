import AppRoutes from './routes/AppRoutes.jsx'
import { SessionProvider } from './context/SessionContext.jsx'
import PublicSettingsProvider from './context/PublicSettingsProvider.jsx'

export default function App() {
  return (
    <SessionProvider>
      <PublicSettingsProvider>
        <AppRoutes />
      </PublicSettingsProvider>
    </SessionProvider>
  )
}
