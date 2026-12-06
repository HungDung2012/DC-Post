import React from 'react'
import ReactDOM from 'react-dom/client'
import { ConfigProvider } from 'antd'
import viVN from 'antd/locale/vi_VN'
import App from './App'
import { AuthProvider } from './auth/AuthContext'
import 'antd/dist/reset.css'
import 'leaflet/dist/leaflet.css'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConfigProvider
      locale={viVN}
      theme={{
        token: {
          colorPrimary: '#e11d36',
          borderRadius: 8,
          fontSize: 14,
          controlHeight: 38,
          colorText: '#18212b',
          colorTextSecondary: '#64748b',
          colorBorder: '#d8dfe8',
          fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          colorBgLayout: '#f3f3f4'
        }
      }}
    >
      <AuthProvider><App /></AuthProvider>
    </ConfigProvider>
  </React.StrictMode>
)
