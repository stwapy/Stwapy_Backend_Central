import { FastifyInstance } from 'fastify';
import { centralStore } from '../store.js';
import { authenticate, requireSuperAdmin } from '../auth.js';

export async function stateRoutes(fastify: FastifyInstance) {
  // Public list of states
  fastify.get('/api/v1/states', async (request, reply) => {
    const states = centralStore.getAllStates();
    return {
      success: true,
      data: states,
      count: states.length,
      timestamp: new Date().toISOString()
    };
  });

  // Also support /states directly
  fastify.get('/states', async (request, reply) => {
    const states = centralStore.getAllStates();
    return {
      success: true,
      data: states,
      count: states.length,
      timestamp: new Date().toISOString()
    };
  });

  // State details
  fastify.get('/api/v1/states/:code', async (request, reply) => {
    const { code } = request.params as { code: string };
    const state = centralStore.findStateByCode(code);
    if (!state) {
      return reply.status(404).send({
        success: false,
        message: `State with code '${code}' not found`,
        timestamp: new Date().toISOString()
      });
    }
    return {
      success: true,
      data: state,
      timestamp: new Date().toISOString()
    };
  });

  // Register or update state (Admin)
  fastify.post('/api/v1/admin/states', async (request, reply) => {
    try {
      const user = authenticate(request);
      requireSuperAdmin(user);

      const body = (request.body as any) || {};
      if (!body.stateCode || !body.stateName) {
        return reply.status(400).send({
          success: false,
          message: 'stateCode and stateName are required',
          timestamp: new Date().toISOString()
        });
      }

      const state = centralStore.addOrUpdateState(body);

      centralStore.addAuditLog({
        userId: user.id,
        userEmail: user.email,
        action: 'STATE_REGISTERED',
        resource: 'STATES',
        details: body,
        ipAddress: request.ip
      });

      return reply.status(201).send({
        success: true,
        message: `State ${state.stateName} registered successfully`,
        data: state,
        timestamp: new Date().toISOString()
      });
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({
        success: false,
        message: err.message,
        timestamp: new Date().toISOString()
      });
    }
  });
}
