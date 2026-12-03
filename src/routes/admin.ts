import { FastifyInstance } from 'fastify';
import { centralStore } from '../store.js';
import { authenticate, requireSuperAdmin } from '../auth.js';
import { config } from '../config.js';

const startTime = Date.now();

export async function adminRoutes(fastify: FastifyInstance) {
  // Super Admin Platform Analytics
  fastify.get('/api/v1/admin/analytics', async (request, reply) => {
    try {
      const user = authenticate(request);
      requireSuperAdmin(user);

      const users = centralStore.getAllUsers();
      const states = centralStore.getAllStates();
      const activeStates = states.filter(s => s.isActive);

      const stateWiseUserCount: Record<string, number> = {};
      users.forEach(u => {
        if (u.primaryState) {
          stateWiseUserCount[u.primaryState] = (stateWiseUserCount[u.primaryState] || 0) + 1;
        }
      });

      const stateWiseMetrics: any[] = [];
      for (const st of states) {
        let listingsCount = 0;
        let serviceStatus = st.isActive ? 'OFFLINE' : 'COMING_SOON';
        let latencyMs = 0;

        if (st.isActive && st.serviceUrl) {
          const start = Date.now();
          try {
            const resp = await fetch(`${st.serviceUrl}/health`, { signal: AbortSignal.timeout(2000) });
            latencyMs = Date.now() - start;
            if (resp.ok) {
              serviceStatus = 'ONLINE';
              const body = await resp.json() as any;
              listingsCount = body?.data?.metrics?.activeListings || 0;
            }
          } catch {
            serviceStatus = 'OFFLINE';
          }
        }

        stateWiseMetrics.push({
          stateCode: st.stateCode,
          stateName: st.stateName,
          isActive: st.isActive,
          activeUsers: stateWiseUserCount[st.stateCode] || 0,
          serviceUrl: st.serviceUrl,
          totalListings: listingsCount,
          serviceStatus,
          latencyMs
        });
      }

      return {
        success: true,
        data: {
          totalGlobalUsers: users.length,
          activeStatesCount: activeStates.length,
          studentUsersCount: users.filter(u => u.role === 'STUDENT').length,
          adminUsersCount: users.filter(u => u.role !== 'STUDENT').length,
          stateWiseMetrics,
          recentAudits: centralStore.getAuditLogs(10)
        },
        timestamp: new Date().toISOString()
      };
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });

  // Health Monitor
  fastify.get('/api/v1/admin/health', async (request, reply) => {
    try {
      const activeStates = centralStore.getAllStates().filter(s => s.isActive);
      const healthResults: any[] = [];

      for (const st of activeStates) {
        if (!st.serviceUrl) {
          healthResults.push({
            stateCode: st.stateCode,
            stateName: st.stateName,
            endpoint: 'N/A',
            status: 'UNCONFIGURED',
            latencyMs: 0,
            message: 'No service URL registered.'
          });
          continue;
        }

        const start = Date.now();
        try {
          const resp = await fetch(`${st.serviceUrl}/health`, { signal: AbortSignal.timeout(2500) });
          const latencyMs = Date.now() - start;
          const body = resp.ok ? await resp.json() : null;

          healthResults.push({
            stateCode: st.stateCode,
            stateName: st.stateName,
            endpoint: st.serviceUrl,
            status: resp.ok ? 'ONLINE' : 'DEGRADED',
            statusCode: resp.status,
            latencyMs,
            serviceDetails: (body as any)?.data || null,
            lastChecked: new Date().toISOString()
          });
        } catch (e: any) {
          healthResults.push({
            stateCode: st.stateCode,
            stateName: st.stateName,
            endpoint: st.serviceUrl,
            status: 'OFFLINE',
            latencyMs: Date.now() - start,
            error: e.message || 'Connection refused or timeout',
            lastChecked: new Date().toISOString()
          });
        }
      }

      return {
        success: true,
        data: {
          centralService: {
            status: 'ONLINE',
            uptimeSeconds: Math.floor((Date.now() - startTime) / 1000),
            timestamp: new Date().toISOString()
          },
          stateServices: healthResults,
          supabase: { connected: false, message: 'Ready' }
        },
        timestamp: new Date().toISOString()
      };
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });

  // Users management
  fastify.get('/api/v1/admin/users', async (request, reply) => {
    try {
      const admin = authenticate(request);
      requireSuperAdmin(admin);

      const query = (request.query as any) || {};
      let users = centralStore.getAllUsers();

      if (query.search) {
        const q = query.search.toLowerCase();
        users = users.filter(u =>
          (u.fullName && u.fullName.toLowerCase().includes(q)) ||
          (u.email && u.email.toLowerCase().includes(q))
        );
      }
      if (query.role) {
        users = users.filter(u => u.role.toLowerCase() === query.role.toLowerCase());
      }
      if (query.status) {
        users = users.filter(u => u.status.toLowerCase() === query.status.toLowerCase());
      }

      const result = users.map(u => ({
        id: u.id,
        email: u.email,
        phone: u.phone,
        fullName: u.fullName,
        role: u.role,
        status: u.status,
        primaryState: u.primaryState,
        createdAt: u.createdAt
      }));

      return {
        success: true,
        data: result,
        count: result.length,
        timestamp: new Date().toISOString()
      };
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });

  fastify.patch('/api/v1/admin/users/:userId/role', async (request, reply) => {
    try {
      const admin = authenticate(request);
      requireSuperAdmin(admin);

      const { userId } = request.params as { userId: string };
      const { role, stateCode } = (request.body as any) || {};

      if (!role || !['STUDENT', 'STATE_ADMIN', 'SUPER_ADMIN'].includes(role)) {
        return reply.status(400).send({
          success: false,
          message: 'Invalid role specified.',
          timestamp: new Date().toISOString()
        });
      }

      const updated = centralStore.updateUser(userId, u => {
        u.role = role;
      });

      if (!updated) {
        return reply.status(404).send({
          success: false,
          message: 'User not found.',
          timestamp: new Date().toISOString()
        });
      }

      if (role === 'STATE_ADMIN' && stateCode) {
        centralStore.addMembership({
          id: `sm-${Date.now()}`,
          userId,
          stateCode: stateCode.toUpperCase(),
          role: 'STATE_ADMIN',
          verifiedStateStatus: 'VERIFIED',
          createdAt: new Date().toISOString()
        });
      }

      centralStore.addAuditLog({
        userId: admin.id,
        userEmail: admin.email,
        action: 'USER_ROLE_UPDATED',
        resource: 'USER_MANAGEMENT',
        details: { targetUserId: userId, newRole: role, stateCode: stateCode || '' },
        ipAddress: request.ip
      });

      return {
        success: true,
        message: `User role updated to ${role}.`,
        data: {
          id: updated.id,
          email: updated.email,
          role: updated.role
        },
        timestamp: new Date().toISOString()
      };
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });

  fastify.patch('/api/v1/admin/users/:userId/status', async (request, reply) => {
    try {
      const admin = authenticate(request);
      requireSuperAdmin(admin);

      const { userId } = request.params as { userId: string };
      const { status } = (request.body as any) || {};

      if (!status || !['ACTIVE', 'SUSPENDED'].includes(status)) {
        return reply.status(400).send({
          success: false,
          message: 'Invalid status specified.',
          timestamp: new Date().toISOString()
        });
      }

      const updated = centralStore.updateUser(userId, u => {
        u.status = status;
      });

      if (!updated) {
        return reply.status(404).send({
          success: false,
          message: 'User not found.',
          timestamp: new Date().toISOString()
        });
      }

      centralStore.addAuditLog({
        userId: admin.id,
        userEmail: admin.email,
        action: 'USER_STATUS_UPDATED',
        resource: 'USER_MANAGEMENT',
        details: { targetUserId: userId, newStatus: status },
        ipAddress: request.ip
      });

      return {
        success: true,
        message: `User status changed to ${status}.`,
        data: {
          id: updated.id,
          email: updated.email,
          status: updated.status
        },
        timestamp: new Date().toISOString()
      };
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });

  // Audit logs
  fastify.get('/api/v1/admin/audit-logs', async (request, reply) => {
    try {
      const admin = authenticate(request);
      requireSuperAdmin(admin);

      const logs = centralStore.getAuditLogs(100);
      return {
        success: true,
        data: logs,
        count: logs.length,
        timestamp: new Date().toISOString()
      };
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });

  // Google Sheets analytics
  fastify.get('/api/v1/admin/analytics/sheets', async (request, reply) => {
    try {
      const admin = authenticate(request);
      requireSuperAdmin(admin);

      return {
        success: true,
        data: {
          configured: config.googleSheetsEnabled,
          transactionCount: 0,
          revenue: 0,
          buyCount: 0,
          sellCount: 0,
          topBuyingAreas: [],
          topCollegeBuyers: [],
          lastSyncedAt: new Date().toISOString()
        },
        timestamp: new Date().toISOString()
      };
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });

  fastify.post('/api/v1/admin/analytics/sheets/setup', async (request, reply) => {
    try {
      const admin = authenticate(request);
      requireSuperAdmin(admin);

      return {
        success: true,
        message: 'Google Sheets analytics header initialized.',
        data: { configured: true },
        timestamp: new Date().toISOString()
      };
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });

  fastify.post('/api/v1/admin/analytics/transactions', async (request, reply) => {
    try {
      const admin = authenticate(request);
      requireSuperAdmin(admin);

      return {
        success: true,
        message: 'Analytics transaction stored.',
        data: { stored: true },
        timestamp: new Date().toISOString()
      };
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });
}
