// Roles use the owner's own words from the master spec, not invented ones:
// full owner / partial owner / normal user.
export type Role = 'full_owner' | 'partial_owner' | 'user';

export const roleLabels: Record<Role, { ar: string; en: string }> = {
  full_owner: { ar: 'مالك كامل', en: 'Full owner' },
  partial_owner: { ar: 'مالك جزئي', en: 'Partial owner' },
  user: { ar: 'مستخدم عادي', en: 'Normal user' },
};

export const permissions = {
  // Only a full owner touches the owners register or grants partial ownership.
  manageOwners: (r: Role | null) => r === 'full_owner',
  manageUsers: (r: Role | null) => r === 'full_owner' || r === 'partial_owner',
  editLibrary: (r: Role | null) => r === 'full_owner' || r === 'partial_owner',
  readLibrary: () => true,
};

// A partial owner can never grant full ownership: that needs the owners register.
export const grantableRoles: Role[] = ['partial_owner', 'user'];
