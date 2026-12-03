import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { config } from './config.js';
import {
  CentralDatabaseSchema,
  UserRecord,
  StateRecord,
  StateMembershipRecord,
  AuditLogRecord,
  CollegeRecord,
  PendingCollegeRecord
} from './types.js';

export class CentralStore {
  private data: CentralDatabaseSchema = {
    users: [],
    states: [],
    stateMemberships: [],
    auditLogs: [],
    colleges: [],
    pendingColleges: []
  };

  private filePath: string;

  constructor() {
    this.filePath = config.dataFile;
    this.init();
  }

  private init() {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Check if dataFile exists
    if (fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        this.data = JSON.parse(raw);
        console.log(`[CentralStore] Loaded central database from ${this.filePath}`);
      } catch (e: any) {
        console.error(`[CentralStore] Error reading ${this.filePath}, re-initializing: ${e.message}`);
        this.data = this.getSeedData();
        this.save();
      }
    } else if (fs.existsSync(config.legacyDbFile)) {
      try {
        const raw = fs.readFileSync(config.legacyDbFile, 'utf-8');
        this.data = JSON.parse(raw);
        this.save();
        console.log(`[CentralStore] Migrated central database from ${config.legacyDbFile}`);
      } catch {
        this.data = this.getSeedData();
        this.save();
      }
    } else {
      this.data = this.getSeedData();
      this.save();
    }

    if (!Array.isArray(this.data.colleges) || this.data.colleges.length === 0) {
      this.data.colleges = this.loadDefaultColleges();
      this.save();
    }

    if (!Array.isArray(this.data.pendingColleges)) {
      this.data.pendingColleges = [];
      this.save();
    }

    // Ensure state OD exists and points to port 4001
    const od = this.data.states.find(s => s.stateCode === 'OD');
    if (!od) {
      this.data.states.push({
        id: 'state-od',
        stateCode: 'OD',
        stateName: 'Odisha',
        isActive: true,
        serviceUrl: 'http://localhost:4001',
        supportedFeatures: ['MARKETPLACE', 'CAMPUS_VERIFICATION', 'CHAT', 'ORDERS'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      this.save();
    }
  }

  private loadDefaultColleges(): CollegeRecord[] {
    const possiblePaths = [
      path.resolve(process.cwd(), '../shared/odisha-colleges.json'),
      path.resolve(process.cwd(), 'shared/odisha-colleges.json'),
      path.resolve('C:/Users/Indrajit Jena/Desktop/Stwapy/shared/odisha-colleges.json')
    ];

    for (const p of possiblePaths) {
      if (fs.existsSync(p)) {
        try {
          const raw = fs.readFileSync(p, 'utf-8');
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            console.log(`[CentralStore] Seeded ${parsed.length} colleges from ${p}`);
            return parsed;
          }
        } catch (e: any) {
          console.error(`[CentralStore] Failed loading colleges from ${p}:`, e.message);
        }
      }
    }
    return [];
  }

  public save() {
    try {
      fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (e: any) {
      console.error(`[CentralStore] Save failed: ${e.message}`);
    }
  }

  private getSeedData(): CentralDatabaseSchema {
    const now = new Date().toISOString();
    const superAdminHash = bcrypt.hashSync('StwapyAdmin@2026', 10);
    const odishaAdminHash = bcrypt.hashSync('OdishaAdmin@2026', 10);

    return {
      users: [
        {
          id: 'user-superadmin-001',
          email: 'admin@stwapy.com',
          phone: '+919876543210',
          passwordHash: superAdminHash,
          fullName: 'Stwapy Central Super Administrator',
          role: 'SUPER_ADMIN',
          status: 'ACTIVE',
          primaryState: 'OD',
          createdAt: now,
          updatedAt: now
        },
        {
          id: 'user-odishaadmin-002',
          email: 'admin.odisha@stwapy.com',
          phone: '+919876543211',
          passwordHash: odishaAdminHash,
          fullName: 'Odisha State Moderator',
          role: 'STATE_ADMIN',
          status: 'ACTIVE',
          primaryState: 'OD',
          createdAt: now,
          updatedAt: now
        }
      ],
      states: [
        {
          id: 'state-od',
          stateCode: 'OD',
          stateName: 'Odisha',
          isActive: true,
          serviceUrl: 'http://localhost:4001',
          supportedFeatures: ['MARKETPLACE', 'CAMPUS_VERIFICATION', 'CHAT', 'ORDERS'],
          createdAt: now,
          updatedAt: now
        }
      ],
      stateMemberships: [
        {
          id: 'sm-001',
          userId: 'user-odishaadmin-002',
          stateCode: 'OD',
          role: 'STATE_ADMIN',
          verifiedStateStatus: 'VERIFIED',
          createdAt: now
        }
      ],
      auditLogs: [],
      colleges: this.loadDefaultColleges(),
      pendingColleges: []
    };
  }

  // Users
  public getAllUsers(): UserRecord[] {
    return [...this.data.users];
  }

  public findUserById(id: string): UserRecord | undefined {
    return this.data.users.find(u => u.id === id);
  }

  public findUserByEmail(email: string): UserRecord | undefined {
    return this.data.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  }

  public createUser(user: UserRecord): UserRecord {
    this.data.users.push(user);
    this.save();
    return user;
  }

  public updateUser(id: string, updater: (u: UserRecord) => void): UserRecord | null {
    const user = this.findUserById(id);
    if (!user) return null;
    updater(user);
    user.updatedAt = new Date().toISOString();
    this.save();
    return user;
  }

  // States
  public getAllStates(): StateRecord[] {
    return [...this.data.states];
  }

  public findStateByCode(code: string): StateRecord | undefined {
    return this.data.states.find(s => s.stateCode.toUpperCase() === code.toUpperCase());
  }

  public addOrUpdateState(state: Partial<StateRecord> & { stateCode: string; stateName: string }): StateRecord {
    const existing = this.findStateByCode(state.stateCode);
    const now = new Date().toISOString();
    if (existing) {
      Object.assign(existing, state);
      existing.updatedAt = now;
      this.save();
      return existing;
    } else {
      const newState: StateRecord = {
        id: `state-${state.stateCode.toLowerCase()}-${Date.now()}`,
        stateCode: state.stateCode.toUpperCase(),
        stateName: state.stateName,
        isActive: state.isActive !== undefined ? state.isActive : true,
        serviceUrl: state.serviceUrl || '',
        supportedFeatures: state.supportedFeatures || ['MARKETPLACE'],
        createdAt: now,
        updatedAt: now
      };
      this.data.states.push(newState);
      this.save();
      return newState;
    }
  }

  // Memberships
  public addMembership(m: StateMembershipRecord) {
    this.data.stateMemberships.push(m);
    this.save();
  }

  // Audit Logs
  public addAuditLog(log: Omit<AuditLogRecord, 'id' | 'timestamp'>): AuditLogRecord {
    const entry: AuditLogRecord = {
      ...log,
      id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString()
    };
    this.data.auditLogs.unshift(entry);
    if (this.data.auditLogs.length > 500) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 500);
    }
    this.save();
    return entry;
  }

  public getAuditLogs(limit: number = 50): AuditLogRecord[] {
    return this.data.auditLogs.slice(0, limit);
  }

  // ========================================================
  // Colleges & Domain Auto-Resolution
  // ========================================================
  public getAllColleges(query?: { search?: string; district?: string; type?: string; limit?: number }): CollegeRecord[] {
    let result = [...(this.data.colleges || [])];

    if (query?.district && query.district !== 'ALL') {
      const d = query.district.toLowerCase();
      result = result.filter(c => c.district.toLowerCase() === d);
    }

    if (query?.type && query.type !== 'ALL') {
      const t = query.type.toUpperCase();
      result = result.filter(c => c.type.toUpperCase() === t);
    }

    if (query?.search && query.search.trim()) {
      const q = query.search.toLowerCase().trim();
      result = result.filter(c =>
        c.name.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.district.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.domains.some(d => d.toLowerCase().includes(q))
      );
    }

    if (query?.limit && query.limit > 0) {
      return result.slice(0, query.limit);
    }

    return result;
  }

  public findCollegeById(id: string): CollegeRecord | undefined {
    return (this.data.colleges || []).find(c => c.id === id);
  }

  public findCollegeByName(name: string): CollegeRecord | undefined {
    if (!name) return undefined;
    const clean = name.trim().toLowerCase();
    return (this.data.colleges || []).find(c =>
      c.name.toLowerCase() === clean ||
      c.shortName.toLowerCase() === clean
    );
  }

  public findCollegeByDomain(domain: string): CollegeRecord | undefined {
    if (!domain) return undefined;
    const clean = domain.trim().toLowerCase();
    return (this.data.colleges || []).find(c =>
      c.domains && c.domains.some(d => d.toLowerCase() === clean || clean.endsWith(`.${d.toLowerCase()}`))
    );
  }

  /**
   * Helper: Check if a college in the list has a similar name or matches the domain prefix.
   * Compares:
   * 1. Direct domain in domains array
   * 2. Acronym of college name (e.g. "Parala Maharaja Engineering College" -> "PMEC")
   * 3. ShortName equals domain prefix or vice versa
   * 4. Full name includes domain prefix (e.g. "ravenshaw" in "Ravenshaw University")
   * 5. Known Odisha academic domain abbreviations
   */
  public findSimilarCollegeInList(domain: string): CollegeRecord | undefined {
    if (!domain) return undefined;
    const cleanDomain = domain.trim().toLowerCase();
    const domainPrefix = cleanDomain.split('.')[0].trim().toLowerCase();
    const colleges = this.data.colleges || [];

    // 1. Direct match on existing domains
    const direct = colleges.find(c =>
      c.domains && c.domains.some(d => d.toLowerCase() === cleanDomain || cleanDomain.endsWith(`.${d.toLowerCase()}`))
    );
    if (direct) return direct;

    // 2. Known institutional domain prefixes for Odisha colleges
    const KNOWN_ACRONYMS: Record<string, string> = {
      'pmec': 'parala maharaja engineering college',
      'kiit': 'kalinga institute of industrial technology',
      'nitrkl': 'national institute of technology',
      'nit': 'national institute of technology',
      'iitbbs': 'indian institute of technology',
      'iit': 'indian institute of technology',
      'vssut': 'veer surendra sai university of technology',
      'outr': 'odisha university of technology and research',
      'cet': 'odisha university of technology and research',
      'igit': 'indira gandhi institute of technology',
      'igitsarang': 'indira gandhi institute of technology',
      'iiit-bh': 'international institute of information technology',
      'iiit': 'international institute of information technology',
      'soa': "siksha 'o' anusandhan",
      'iter': "siksha 'o' anusandhan",
      'cvrce': 'c. v. raman global university',
      'cgu': 'c. v. raman global university',
      'cvraman': 'c. v. raman global university',
      'silicon': 'silicon university',
      'gita': 'gandhi institute for technological advancement',
      'gec': 'gandhi engineering college',
      'nist': 'nist university',
      'giet': 'giet university',
      'cutm': 'centurion university of technology and management',
      'xim': 'xim university',
      'bgu': 'birla global university',
      'srisriuniversity': 'sri sri university',
      'ravenshaw': 'ravenshaw university',
      'ravenshawuniversity': 'ravenshaw university',
      'utkal': 'utkal university',
      'utkaluniversity': 'utkal university',
      'rdwu': "rama devi women's university",
      'rdwuniversity': "rama devi women's university",
      'suniv': 'sambalpur university',
      'buodisha': 'berhampur university',
      'fmuniversity': 'fakir mohan autonomous college',
      'fmu': 'fakir mohan autonomous college',
      'gcekjr': 'government college of engineering, keonjhar',
      'gcek': 'government college of engineering',
      'gcekbpatna': 'government college of engineering, kalahandi',
      'aiimsbhubaneswar': 'all india institute of medical sciences',
      'aiims': 'all india institute of medical sciences',
      'scbmch': 'scb medical college and hospital',
      'scb': 'scb medical college and hospital',
      'mkcgmch': 'maharaja krishna chandra gajapati medical college',
      'mkcg': 'maharaja krishna chandra gajapati medical college',
      'vimsar': 'veer surendra sai institute of medical sciences',
      'nluo': 'national law university odisha',
      'ouat': 'odisha university of agriculture and technology',
      'cipet': 'central institute of petrochemicals engineering and technology',
      'trident': 'trident academy of technology',
      'rec': 'raajdhani engineering college',
      'siet': 'synergy institute of engineering and technology',
      'kist': 'konark institute of science and technology',
      'abit': 'ajay binay institute of technology'
    };

    if (KNOWN_ACRONYMS[domainPrefix]) {
      const target = KNOWN_ACRONYMS[domainPrefix];
      const match = colleges.find(c => c.name.toLowerCase().includes(target) || c.shortName.toLowerCase().includes(target));
      if (match) return match;
    }

    // 3. Exact shortName match
    const byShortName = colleges.find(c => {
      const sn = (c.shortName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      return sn === domainPrefix;
    });
    if (byShortName) return byShortName;

    // 4. Acronym computed from words of multi-word official college names (min 2 words, min 2 chars)
    // e.g. "Parala Maharaja Engineering College" -> words ["Parala", "Maharaja", "Engineering", "College"] -> "pmec"
    for (const c of colleges) {
      if (c.source === 'AUTO_DOMAIN') continue;
      const words = c.name
        .replace(/[^a-zA-Z0-9\s]/g, '')
        .split(/\s+/)
        .filter(w => !['of', 'and', 'the', 'in', 'at', 'for', 'to'].includes(w.toLowerCase()));
      if (words.length >= 2) {
        const acronym = words.map(w => w[0]).join('').toLowerCase();
        if (acronym.length >= 2 && acronym === domainPrefix) {
          return c;
        }
      }
    }

    // 5. Significant word containment (at least 5 characters, non-generic, official colleges only)
    const GENERIC = ['college', 'institute', 'engineering', 'technology', 'university', 'polytechnic', 'science'];
    if (domainPrefix.length >= 5 && !GENERIC.includes(domainPrefix)) {
      const byWord = colleges.find(c => {
        if (c.source === 'AUTO_DOMAIN') return false;
        const cleanName = c.name.toLowerCase().replace(/[^a-z0-9]/g, '');
        return cleanName.includes(domainPrefix);
      });
      if (byWord) return byWord;
    }

    return undefined;
  }

  /**
   * Domain-based Auto-Registration:
   * When a college domain student registers:
   * 1. Detect the domain name and check the existing list for a similar college name / acronym.
   * 2. If a similar college is found, associate with that college and record this domain.
   * 3. IF NOT LISTED and no similar college name found:
   *    Add that as a NEW COLLEGE NAME in this list (e.g. pmec.ac.in -> PMEC),
   *    store it permanently in the database so it's searchable for future students,
   *    and auto-verify the student!
   */
  public autoRegisterCollegeFromDomain(domain: string): CollegeRecord & { isNewAutoAdded?: boolean } {
    const cleanDomain = domain.trim().toLowerCase();
    const domainPrefix = cleanDomain.split('.')[0].trim().toLowerCase();
    const collegeShortName = domainPrefix.toUpperCase();

    // Check if college with similar name or acronym already exists in list
    const existing = this.findSimilarCollegeInList(cleanDomain);
    if (existing) {
      if (!existing.domains) existing.domains = [];
      if (!existing.domains.includes(cleanDomain)) {
        existing.domains.push(cleanDomain);
        this.save();
      }
      return { ...existing, isNewAutoAdded: false };
    }

    // Check if college with this short name already exists
    const existingByName = (this.data.colleges || []).find(c =>
      c.shortName.toLowerCase() === collegeShortName.toLowerCase() ||
      c.name.toLowerCase() === collegeShortName.toLowerCase()
    );

    if (existingByName) {
      if (!existingByName.domains) existingByName.domains = [];
      if (!existingByName.domains.includes(cleanDomain)) {
        existingByName.domains.push(cleanDomain);
        this.save();
      }
      return { ...existingByName, isNewAutoAdded: false };
    }

    // NOT LISTED AND NO SIMILAR COLLEGE FOUND -> ADD THAT AS NEW COLLEGE NAME IN THIS LIST!
    const now = new Date().toISOString();
    const newCollege: CollegeRecord = {
      id: `clg-auto-${domainPrefix.toLowerCase()}-${Date.now().toString(36)}`,
      name: `${collegeShortName}`,
      shortName: collegeShortName,
      district: 'Odisha',
      city: 'Campus',
      type: 'ENGINEERING',
      address: `${collegeShortName} Campus, Odisha`,
      domains: [cleanDomain],
      status: 'VERIFIED',
      source: 'AUTO_DOMAIN',
      createdAt: now
    };

    if (!Array.isArray(this.data.colleges)) {
      this.data.colleges = [];
    }
    this.data.colleges.unshift(newCollege);
    this.save();

    this.addAuditLog({
      action: 'COLLEGE_AUTO_REGISTERED_FROM_DOMAIN',
      resource: 'COLLEGES',
      details: {
        domain: cleanDomain,
        collegeName: newCollege.name,
        collegeId: newCollege.id
      }
    });

    console.log(`[CentralStore] Auto-registered new college from domain '${cleanDomain}': ${newCollege.name} (Added to directory list)`);
    return { ...newCollege, isNewAutoAdded: true };
  }

  // ========================================================
  // "Other" Custom College Requests & Admin Approvals
  // ========================================================
  public submitPendingCollege(data: {
    collegeName: string;
    collegeAddress: string;
    district: string;
    studentId: string;
    studentName: string;
    studentEmail: string;
    registrationNo: string;
    idCardUrl: string;
  }): PendingCollegeRecord {
    const now = new Date().toISOString();
    const record: PendingCollegeRecord = {
      id: `pending-clg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      collegeName: data.collegeName.trim(),
      collegeAddress: data.collegeAddress.trim(),
      district: data.district.trim(),
      studentId: data.studentId,
      studentName: data.studentName.trim(),
      studentEmail: data.studentEmail.trim().toLowerCase(),
      registrationNo: data.registrationNo.trim(),
      idCardUrl: data.idCardUrl,
      status: 'PENDING',
      createdAt: now
    };

    if (!Array.isArray(this.data.pendingColleges)) {
      this.data.pendingColleges = [];
    }
    this.data.pendingColleges.unshift(record);

    // Update student's verification status to PENDING
    this.updateUser(data.studentId, u => {
      u.collegeName = record.collegeName;
      u.collegeIdNumber = record.registrationNo;
      u.idCardImageUrl = record.idCardUrl;
      u.verificationStatus = 'PENDING';
      u.canSell = false;
    });

    this.addAuditLog({
      userId: data.studentId,
      userEmail: data.studentEmail,
      action: 'CUSTOM_COLLEGE_VERIFICATION_SUBMITTED',
      resource: 'COLLEGES',
      details: {
        pendingId: record.id,
        collegeName: record.collegeName,
        district: record.district
      }
    });

    this.save();
    return record;
  }

  public getPendingColleges(): PendingCollegeRecord[] {
    return [...(this.data.pendingColleges || [])];
  }

  public findPendingCollegeById(id: string): PendingCollegeRecord | undefined {
    return (this.data.pendingColleges || []).find(p => p.id === id);
  }

  public approvePendingCollege(pendingId: string, reviewedBy: string = 'Super Administrator'): { college: CollegeRecord; student: UserRecord | null } | null {
    const pending = this.findPendingCollegeById(pendingId);
    if (!pending || pending.status !== 'PENDING') return null;

    const now = new Date().toISOString();
    pending.status = 'APPROVED';
    pending.reviewedAt = now;
    pending.reviewedBy = reviewedBy;

    // Check if college already exists
    let college = this.findCollegeByName(pending.collegeName);
    if (!college) {
      college = {
        id: `clg-approved-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        name: pending.collegeName,
        shortName: pending.collegeName.split(' ')[0] || pending.collegeName,
        district: pending.district || 'Khordha',
        city: pending.collegeAddress.split(',')[0]?.trim() || pending.district || 'Odisha',
        type: 'DEGREE',
        address: pending.collegeAddress,
        domains: [],
        status: 'VERIFIED',
        source: 'ADMIN_APPROVED',
        createdAt: now
      };
      if (!Array.isArray(this.data.colleges)) this.data.colleges = [];
      this.data.colleges.push(college);
    }

    // Verify submitting student
    let student: UserRecord | null = null;
    if (pending.studentId) {
      student = this.updateUser(pending.studentId, u => {
        u.collegeName = pending.collegeName;
        u.verificationStatus = 'VERIFIED';
        u.canSell = true;
      });
    }

    this.addAuditLog({
      action: 'CUSTOM_COLLEGE_APPROVED',
      resource: 'COLLEGES',
      details: {
        pendingId: pending.id,
        collegeId: college.id,
        collegeName: college.name,
        approvedBy: reviewedBy
      }
    });

    this.save();
    return { college, student };
  }

  public rejectPendingCollege(pendingId: string, reason: string, reviewedBy: string = 'Super Administrator'): PendingCollegeRecord | null {
    const pending = this.findPendingCollegeById(pendingId);
    if (!pending) return null;

    const now = new Date().toISOString();
    pending.status = 'REJECTED';
    pending.rejectionReason = reason;
    pending.reviewedAt = now;
    pending.reviewedBy = reviewedBy;

    // Update student's verification status
    if (pending.studentId) {
      this.updateUser(pending.studentId, u => {
        u.verificationStatus = 'REJECTED';
        u.rejectionReason = reason;
        u.canSell = false;
      });
    }

    this.addAuditLog({
      action: 'CUSTOM_COLLEGE_REJECTED',
      resource: 'COLLEGES',
      details: {
        pendingId: pending.id,
        collegeName: pending.collegeName,
        reason,
        rejectedBy: reviewedBy
      }
    });

    this.save();
    return pending;
  }
}

export const centralStore = new CentralStore();
