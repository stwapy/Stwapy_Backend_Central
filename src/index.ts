import Fastify from 'fastify';
import cors from '@fastify/cors';
import { config } from './config.js';
import { healthRoutes } from './routes/health.js';
import { authRoutes } from './routes/auth.js';
import { stateRoutes } from './routes/states.js';
import { adminRoutes } from './routes/admin.js';
import { searchRoutes, notificationRoutes } from './routes/search.js';
import { proxyRoutes } from './routes/proxy.js';
import { collegeRoutes } from './routes/colleges.js';

const fastify = Fastify({
  logger: {
    level: 'info'
  }
});

async function main() {
  await fastify.register(cors, {
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
  });

  // Register routes
  await fastify.register(healthRoutes);
  await fastify.register(authRoutes);
  await fastify.register(collegeRoutes);
  await fastify.register(stateRoutes);
  await fastify.register(adminRoutes);
  await fastify.register(searchRoutes);
  await fastify.register(notificationRoutes);
  await fastify.register(proxyRoutes);

  try {
    await fastify.listen({ port: config.port, host: '0.0.0.0' });
    console.log(`====================================================`);
    console.log(`  STWAPY CENTRAL BACKEND (FASTIFY + TYPESCRIPT)`);
    console.log(`  Operated by ${config.companyName}`);
    console.log(`  Port: ${config.port}`);
    console.log(`====================================================`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

main();
