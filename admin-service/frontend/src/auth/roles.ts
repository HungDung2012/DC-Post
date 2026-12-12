export const roleLabels = {
  Admin: 'Quản trị viên',
  WarehouseStaff: 'Nhân viên kho',
  Shipper: 'Nhân viên vận chuyển',
}

export type SystemRole = keyof typeof roleLabels
type Account = { roles?: readonly { role_name: string }[] } | null | undefined

export function hasAnyRole(user: Account, allowedRoles: readonly SystemRole[]): boolean {
  return user?.roles?.some(role => allowedRoles.some(name => name === role.role_name)) ?? false
}

export const isAdmin = (user: Account) => hasAnyRole(user, ['Admin'])
export const isWarehouseStaff = (user: Account) => hasAnyRole(user, ['WarehouseStaff'])
export const isShipper = (user: Account) => hasAnyRole(user, ['Shipper'])

export function getHomeRoute(user: Account) {
  if (isAdmin(user)) return '/'
  if (isWarehouseStaff(user)) return '/warehouse'
  if (isShipper(user)) return '/delivery'
  return '/login'
}

export const canUseSystem = (user: Account) => getHomeRoute(user) !== '/login'

export function parcelAssignmentPath(user: Account) {
  if (isAdmin(user)) return '/parcel-assignment'
  if (isWarehouseStaff(user)) return '/warehouse/parcel-assignment'
}

export function warehouseAdminRedirect(user: Account, pathname: string) {
  if (!isAdmin(user)) return undefined
  const target = pathname.slice('/warehouse'.length).replace(/\/$/, '')
  return ['/warehouses', '/products', '/inventory', '/parcels', '/profile', '/parcel-assignment'].includes(target) ? target : '/'
}
