import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { centralStore } from '../store.js';
import { authenticate, authenticateOptional, requireAdmin, isStudentEmail } from '../auth.js';

export async function collegeRoutes(fastify: FastifyInstance) {
  // Public College Search & Directory
  fastify.get('/api/v1/colleges', async (request: FastifyRequest, reply: FastifyReply) => {
    const query = (request.query as any) || {};
    const colleges = centralStore.getAllColleges({
      search: query.search,
      district: query.district,
      type: query.type,
      limit: query.limit ? parseInt(query.limit, 10) : undefined
    });

    return {
      success: true,
      count: colleges.length,
      data: colleges,
      timestamp: new Date().toISOString()
    };
  });

  // Get College by ID
  fastify.get('/api/v1/colleges/:id', async (request: FastifyRequest, reply: FastifyReply) => {
    const { id } = (request.params as any) || {};
    const college = centralStore.findCollegeById(id);
    if (!college) {
      return reply.status(404).send({
        success: false,
        message: 'College not found',
        timestamp: new Date().toISOString()
      });
    }

    return {
      success: true,
      data: college,
      timestamp: new Date().toISOString()
    };
  });

  // Domain Auto-Detection & Instant Registration Endpoint
  fastify.post('/api/v1/colleges/detect', async (request: FastifyRequest, reply: FastifyReply) => {
    const body = (request.body as any) || {};
    const email = body.email ? body.email.trim().toLowerCase() : '';

    if (!email || !email.includes('@')) {
      return reply.status(400).send({
        success: false,
        message: 'Valid email address is required',
        timestamp: new Date().toISOString()
      });
    }

    const domain = email.split('@')[1].trim().toLowerCase();
    const isAcademic = isStudentEmail(email);

    if (!isAcademic) {
      return {
        success: true,
        isAcademic: false,
        domain,
        message: 'Normal personal email address',
        data: null,
        timestamp: new Date().toISOString()
      };
    }

    // Resolve existing college by domain or similar college name, or auto-add new college name to list
    const resolved = centralStore.autoRegisterCollegeFromDomain(domain);
    const isNewAutoAdded = resolved.isNewAutoAdded ?? false;

    return {
      success: true,
      isAcademic: true,
      isNewAutoAdded,
      domain,
      data: resolved,
      timestamp: new Date().toISOString()
    };
  });

  // Submit "Other" Custom College with Student Proof
  fastify.post('/api/v1/colleges/submit-other', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = authenticate(request);
      const body = (request.body as any) || {};

      const { collegeName, collegeAddress, district, registrationNo, idCardUrl, studentName } = body;

      if (!collegeName || !collegeAddress || !registrationNo || !idCardUrl) {
        return reply.status(400).send({
          success: false,
          message: 'collegeName, collegeAddress, registrationNo, and idCardUrl are required for custom college verification',
          timestamp: new Date().toISOString()
        });
      }

      const pendingRecord = centralStore.submitPendingCollege({
        collegeName,
        collegeAddress,
        district: district || 'Odisha',
        studentId: user.id,
        studentName: studentName || user.fullName,
        studentEmail: user.email,
        registrationNo,
        idCardUrl
      });

      return reply.status(201).send({
        success: true,
        message: 'Custom college submitted for administrative verification. You can browse and buy items immediately.',
        data: pendingRecord,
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

  // Admin: View Pending Custom College Submissions
  fastify.get('/api/v1/admin/colleges/pending', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = authenticate(request);
      requireAdmin(user);

      const pending = centralStore.getPendingColleges();
      return {
        success: true,
        count: pending.length,
        data: pending,
        timestamp: new Date().toISOString()
      };
    } catch (err: any) {
      return reply.status(err.statusCode || 403).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });

  // Admin: Approve Pending Custom College
  fastify.post('/api/v1/admin/colleges/:id/approve', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = authenticate(request);
      requireAdmin(user);
      const { id } = (request.params as any) || {};

      const result = centralStore.approvePendingCollege(id, user.fullName || user.email);
      if (!result) {
        return reply.status(404).send({
          success: false,
          message: 'Pending college record not found or already reviewed',
          timestamp: new Date().toISOString()
        });
      }

      return {
        success: true,
        message: `College '${result.college.name}' has been approved and permanently added to the verified college directory! Submitting student has been verified.`,
        data: result,
        timestamp: new Date().toISOString()
      };
    } catch (err: any) {
      return reply.status(err.statusCode || 403).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });

  // Admin: Reject Pending Custom College
  fastify.post('/api/v1/admin/colleges/:id/reject', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const user = authenticate(request);
      requireAdmin(user);
      const { id } = (request.params as any) || {};
      const { reason } = (request.body as any) || {};

      const result = centralStore.rejectPendingCollege(id, reason || 'Invalid college details or unverified ID card', user.fullName || user.email);
      if (!result) {
        return reply.status(404).send({
          success: false,
          message: 'Pending college record not found',
          timestamp: new Date().toISOString()
        });
      }

      return {
        success: true,
        message: 'Pending college submission has been rejected',
        data: result,
        timestamp: new Date().toISOString()
      };
    } catch (err: any) {
      return reply.status(err.statusCode || 403).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });
}
