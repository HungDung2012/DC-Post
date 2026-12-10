export const TOKEN_KEY = 'shipment_token'
export const USER_KEY = 'shipment_user'

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

export function expireSession() {
  clearSession()
  if (window.location.pathname !== '/login') window.location.href = '/login'
}

