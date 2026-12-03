import { FastifyInstance } from 'fastify';
import { config } from '../config.js';

const startTime = Date.now();

export async function healthRoutes(fastify: FastifyInstance) {
  fastify.get('/health', async (request, reply) => {
    const uptimeSeconds = Math.floor((Date.now() - startTime) / 1000);
    return {
      success: true,
      data: {
        service: 'Stwapy Central Backend Control Plane (Fastify TypeScript)',
        owner: config.companyName,
        status: 'ONLINE',
        uptimeSeconds,
        timestamp: new Date().toISOString(),
        timezone: 'Asia/Kolkata'
      },
      timestamp: new Date().toISOString()
    };
  });

  fastify.get('/', async (request, reply) => {
    return {
      name: 'Stwapy Central Backend API Gateway',
      version: '1.0.0',
      owner: config.companyName,
      status: 'ONLINE',
      docs: '/api/v1/health'
    };
  });
}
