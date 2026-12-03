import { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { centralStore } from '../store.js';
import { authenticate, generateTokens, isStudentEmail } from '../auth.js';
import { UserRecord, DeliveryAddress } from '../types.js';

export async function authRoutes(fastify: FastifyInstance) {
  // Login
  fastify.post('/api/v1/auth/login', async (request, reply) => {
    const { email, password } = (request.body as any) || {};

    if (!email || !password) {
      return reply.status(400).send({
        success: false,
        message: 'Email and password are required',
        timestamp: new Date().toISOString()
      });
    }

    const user = centralStore.findUserByEmail(email);
    if (!user || !user.passwordHash || !bcrypt.compareSync(password, user.passwordHash)) {
      return reply.status(401).send({
        success: false,
        message: 'Invalid email or password',
        timestamp: new Date().toISOString()
      });
    }

    if (user.status === 'SUSPENDED') {
      return reply.status(403).send({
        success: false,
        message: 'Your account has been suspended. Please contact administrator.',
        timestamp: new Date().toISOString()
      });
    }

    const tokens = generateTokens(user);

    centralStore.addAuditLog({
      userId: user.id,
      userEmail: user.email,
      action: 'USER_LOGIN',
      resource: 'AUTH',
      ipAddress: request.ip
    });

    const { passwordHash, ...userClean } = user;
    return {
      success: true,
      message: 'Authentication successful',
      data: {
        user: userClean,
        tokens
      },
      timestamp: new Date().toISOString()
    };
  });

  // Register
  fastify.post('/api/v1/auth/register', async (request, reply) => {
    const { email, password, fullName, phone, primaryState = 'OD' } = (request.body as any) || {};

    if (!email || !password || !fullName) {
      return reply.status(400).send({
        success: false,
        message: 'Email, password, and full name are required',
        timestamp: new Date().toISOString()
      });
    }

    const existing = centralStore.findUserByEmail(email);
    if (existing) {
      return reply.status(409).send({
        success: false,
        message: 'A user with this email address already exists',
        timestamp: new Date().toISOString()
      });
    }

    const now = new Date().toISOString();
    const cleanEmail = email.trim().toLowerCase();
    const isAcademic = isStudentEmail(cleanEmail);

    let assignedCollegeName = (request.body as any)?.collegeName;
    let verificationStatus = isAcademic ? 'AUTO_VERIFIED' : 'UNVERIFIED';
    let canSell = isAcademic;

    if (isAcademic) {
      const domain = cleanEmail.split('@')[1].trim().toLowerCase();
      let college = centralStore.findCollegeByDomain(domain);
      if (!college) {
        college = centralStore.autoRegisterCollegeFromDomain(domain);
      }
      assignedCollegeName = college.name;
    }

    const newUser: UserRecord = {
      id: `user-student-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      email: cleanEmail,
      phone: phone ? phone.trim() : undefined,
      passwordHash: bcrypt.hashSync(password, 10),
      fullName: fullName.trim(),
      role: 'STUDENT',
      accountType: isAcademic ? 'INSTITUTE_STUDENT' : 'STUDENT',
      collegeName: assignedCollegeName,
      status: 'ACTIVE',
      primaryState: primaryState.toUpperCase(),
      verificationStatus,
      canSell,
      profileComplete: true,
      createdAt: now,
      updatedAt: now
    };

    centralStore.createUser(newUser);

    // If student using normal email submitted "Other" custom college
    const body = (request.body as any) || {};
    if (!isAcademic && (body.isCustomCollege || body.customCollegeName)) {
      centralStore.submitPendingCollege({
        collegeName: body.customCollegeName || body.collegeName || 'Custom College',
        collegeAddress: body.collegeAddress || 'Odisha',
        district: body.district || 'Odisha',
        studentId: newUser.id,
        studentName: newUser.fullName,
        studentEmail: newUser.email,
        registrationNo: body.registrationNo || body.collegeIdNumber || '',
        idCardUrl: body.idCardUrl || body.idCardImageUrl || ''
      });
    }

    const tokens = generateTokens(newUser);

    centralStore.addAuditLog({
      userId: newUser.id,
      userEmail: newUser.email,
      action: 'USER_REGISTERED',
      resource: 'AUTH',
      details: {
        isAcademic,
        collegeName: assignedCollegeName
      },
      ipAddress: request.ip
    });

    const { passwordHash, ...userClean } = newUser;
    return reply.status(201).send({
      success: true,
      message: 'Account created successfully',
      data: {
        user: userClean,
        tokens
      },
      timestamp: now
    });
  });

  // Firebase sync
  fastify.post('/api/v1/auth/firebase-sync', async (request, reply) => {
    const { email, fullName, avatarUrl, firebaseUid, primaryState = 'OD' } = (request.body as any) || {};

    if (!email) {
      return reply.status(400).send({
        success: false,
        message: 'Email is required for Firebase sync',
        timestamp: new Date().toISOString()
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    let user = centralStore.findUserByEmail(cleanEmail);
    const now = new Date().toISOString();

    if (!user) {
      const isAcademic = isStudentEmail(cleanEmail);
      let assignedCollegeName = undefined;
      if (isAcademic) {
        const domain = cleanEmail.split('@')[1].trim().toLowerCase();
        let college = centralStore.findCollegeByDomain(domain);
        if (!college) {
          college = centralStore.autoRegisterCollegeFromDomain(domain);
        }
        assignedCollegeName = college.name;
      }

      user = {
        id: `user-fb-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        email: cleanEmail,
        fullName: fullName || cleanEmail.split('@')[0],
        avatarUrl,
        role: 'STUDENT',
        accountType: isAcademic ? 'INSTITUTE_STUDENT' : 'STUDENT',
        collegeName: assignedCollegeName,
        status: 'ACTIVE',
        primaryState: primaryState.toUpperCase(),
        verificationStatus: isAcademic ? 'AUTO_VERIFIED' : 'UNVERIFIED',
        canSell: isAcademic,
        profileComplete: true,
        createdAt: now,
        updatedAt: now
      };
      centralStore.createUser(user);
    } else {
      centralStore.updateUser(user.id, u => {
        if (fullName) u.fullName = fullName;
        if (avatarUrl) u.avatarUrl = avatarUrl;
        if (isStudentEmail(cleanEmail) && !u.collegeName) {
          const domain = cleanEmail.split('@')[1].trim().toLowerCase();
          let college = centralStore.findCollegeByDomain(domain);
          if (!college) college = centralStore.autoRegisterCollegeFromDomain(domain);
          u.collegeName = college.name;
          u.verificationStatus = 'AUTO_VERIFIED';
          u.canSell = true;
          u.accountType = 'INSTITUTE_STUDENT';
        }
      });
    }

    const tokens = generateTokens(user);
    const { passwordHash, ...userClean } = user;

    return {
      success: true,
      message: 'Firebase sync completed',
      data: {
        user: userClean,
        tokens
      },
      timestamp: now
    };
  });

  // Auth me
  fastify.get('/api/v1/auth/me', async (request, reply) => {
    try {
      const user = authenticate(request);
      const { passwordHash, ...userClean } = user;
      return {
        success: true,
        data: {
          user: userClean
        },
        timestamp: new Date().toISOString()
      };
    } catch (err: any) {
      return reply.status(err.statusCode || 401).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });

  // Addresses
  fastify.get('/api/v1/auth/addresses', async (request, reply) => {
    try {
      const user = authenticate(request);
      return {
        success: true,
        data: user.addresses || [],
        timestamp: new Date().toISOString()
      };
    } catch (err: any) {
      return reply.status(err.statusCode || 401).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });

  fastify.post('/api/v1/auth/addresses', async (request, reply) => {
    try {
      const user = authenticate(request);
      const body = (request.body as any) || {};

      const newAddress: DeliveryAddress = {
        id: `addr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        userId: user.id,
        label: body.label || 'Campus Address',
        fullName: body.fullName || user.fullName,
        phone: body.phone || user.phone || '',
        stateCode: body.stateCode || user.primaryState || 'OD',
        district: body.district || '',
        city: body.city || '',
        pinCode: body.pinCode || '',
        campusOrHostel: body.campusOrHostel || '',
        meetingPointNotes: body.meetingPointNotes || '',
        isDefault: body.isDefault !== undefined ? body.isDefault : true,
        createdAt: new Date().toISOString()
      };

      centralStore.updateUser(user.id, u => {
        if (!u.addresses) u.addresses = [];
        if (newAddress.isDefault) {
          u.addresses.forEach(a => a.isDefault = false);
        }
        u.addresses.push(newAddress);
      });

      return reply.status(201).send({
        success: true,
        data: newAddress,
        timestamp: new Date().toISOString()
      });
    } catch (err: any) {
      return reply.status(err.statusCode || 401).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });
}
