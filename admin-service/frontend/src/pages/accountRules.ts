export const PHONE_PATTERN = /^\d{9,15}$/

export function isValidOptionalPhone(value?: string): boolean {
  const phone = value?.trim() ?? ''
  return phone === '' || PHONE_PATTERN.test(phone)
}

type StaffRecord = {
  user_id: number
  status: string
  roles?: { role_name: string }[]
  is_last_admin?: boolean
}

export function getUserDeleteState(
  record: StaffRecord,
  currentUserId?: number,
  activeAdminCount?: number,
): { disabled: boolean; reason?: string } {
  if (record.user_id === currentUserId) {
    return { disabled: true, reason: 'Không thể tự xóa tài khoản đang đăng nhập' }
  }
  if (record.is_last_admin || (
    activeAdminCount !== undefined && activeAdminCount <= 1
    && record.status === 'active' && record.roles?.some(role => role.role_name === 'Admin')
  )) {
    return { disabled: true, reason: 'Không thể xóa tài khoản Quản trị viên cuối cùng đang hoạt động' }
  }
  return { disabled: false }
}

export function shouldShowShipperFields(roles?: string[]): boolean {
  return roles?.includes('Shipper') ?? false
}
