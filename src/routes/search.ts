import { FastifyInstance } from 'fastify';

export async function searchRoutes(fastify: FastifyInstance) {
  fastify.get('/api/v1/search', async (request, reply) => {
    const query = (request.query as any) || {};
    return {
      success: true,
      data: {
        query: query.q || '',
        results: [],
        count: 0
      },
      timestamp: new Date().toISOString()
    };
  });
}

export async function notificationRoutes(fastify: FastifyInstance) {
  fastify.get('/api/v1/notifications', async (request, reply) => {
    return {
      success: true,
      data: [],
      count: 0,
      timestamp: new Date().toISOString()
    };
  });
}
