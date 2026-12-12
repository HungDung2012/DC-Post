import React from 'react'
import ReactDOM from 'react-dom/client'
import { App as AntApp, ConfigProvider } from 'antd'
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
          colorPrimary: '#2563EB',
          colorInfo: '#2563EB',
          colorSuccess: '#16A36A',
          colorWarning: '#D99018',
          colorError: '#DC4C4C',
          borderRadius: 12,
          fontSize: 14,
          controlHeight: 42,
          colorText: '#14243A',
          colorTextSecondary: '#6B7B91',
          colorBorder: '#E4EAF2',
          fontFamily: '"Be Vietnam Pro", Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          colorBgLayout: '#F5F8FC',
        },
        components: {
          Button: { controlHeight: 42, borderRadius: 11, fontWeight: 600 },
          Input: { controlHeight: 44, borderRadius: 11 },
          Select: { controlHeight: 44, borderRadius: 11 },
          Card: { borderRadiusLG: 18 },
          Table: { headerBg: '#F4F7FB', headerColor: '#52647B', rowHoverBg: '#F6F9FE' },
        },
      }}
    >
      <AntApp><AuthProvider><App /></AuthProvider></AntApp>
    </ConfigProvider>
  </React.StrictMode>,
)
