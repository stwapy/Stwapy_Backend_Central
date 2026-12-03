export interface UserRecord {
  id: string;
  email: string;
  phone?: string;
  passwordHash?: string;
  fullName: string;
  avatarUrl?: string;
  role: 'STUDENT' | 'STATE_ADMIN' | 'SUPER_ADMIN';
  accountType?: string;
  collegeName?: string;
  collegeIdNumber?: string;
  idCardImageUrl?: string;
  verificationStatus?: string;
  rejectionReason?: string;
  canSell?: boolean;
  profileComplete?: boolean;
  status: 'ACTIVE' | 'SUSPENDED';
  primaryState: string;
  addresses?: DeliveryAddress[];
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryAddress {
  id: string;
  userId: string;
  label?: string;
  fullName: string;
  phone: string;
  stateCode: string;
  district: string;
  city: string;
  pinCode: string;
  campusOrHostel: string;
  meetingPointNotes?: string;
  isDefault: boolean;
  createdAt: string;
}

export interface StateRecord {
  id: string;
  stateCode: string;
  stateName: string;
  isActive: boolean;
  serviceUrl: string;
  supportedFeatures?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface StateMembershipRecord {
  id: string;
  userId: string;
  stateCode: string;
  role: string;
  verifiedStateStatus: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  userId?: string;
  userEmail?: string;
  action: string;
  resource: string;
  details?: Record<string, any>;
  ipAddress?: string;
  timestamp: string;
}

export interface CollegeRecord {
  id: string;
  name: string;
  shortName: string;
  district: string;
  city: string;
  type: string;
  address: string;
  domains: string[];
  status: 'VERIFIED' | 'PENDING_APPROVAL';
  source: 'SYSTEM' | 'AUTO_DOMAIN' | 'STUDENT_SUBMITTED' | 'ADMIN_APPROVED';
  createdAt: string;
}

export interface PendingCollegeRecord {
  id: string;
  collegeName: string;
  collegeAddress: string;
  district: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  registrationNo: string;
  idCardUrl: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  rejectionReason?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  createdAt: string;
}

export interface CentralDatabaseSchema {
  users: UserRecord[];
  states: StateRecord[];
  stateMemberships: StateMembershipRecord[];
  auditLogs: AuditLogRecord[];
  colleges: CollegeRecord[];
  pendingColleges: PendingCollegeRecord[];
}

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  error?: any;
  count?: number;
  timestamp: string;
}
