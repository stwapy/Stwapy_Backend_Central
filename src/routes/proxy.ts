import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { centralStore } from '../store.js';
import { authenticateOptional } from '../auth.js';
import { createSignedHeaders } from '../signer.js';

export async function proxyRoutes(fastify: FastifyInstance) {
  // Capture all routes matching /api/v1/odisha and /api/v1/states/:stateCode
  const handleProxy = async (request: FastifyRequest, reply: FastifyReply) => {
    const url = request.raw.url || '';
    let resolvedStateCode = 'OD';
    let subPath = '';

    if (url.startsWith('/api/v1/odisha')) {
      resolvedStateCode = 'OD';
      subPath = url.substring('/api/v1/odisha'.length);
    } else {
      const match = url.match(/^\/api\/v1\/states\/([^\/?#]+)(.*)/);
      if (match) {
        resolvedStateCode = match[1].toUpperCase();
        subPath = match[2] || '';
      } else {
        return reply.status(404).send({
          success: false,
          message: 'State not specified',
          timestamp: new Date().toISOString()
        });
      }
    }

    if (!subPath || subPath === '') {
      subPath = '/';
    }

    const stateRecord = centralStore.findStateByCode(resolvedStateCode);
    if (!stateRecord) {
      return reply.status(404).send({
        success: false,
        message: `State with code '${resolvedStateCode}' does not exist in the Stwapy registry.`,
        timestamp: new Date().toISOString()
      });
    }

    if (!stateRecord.isActive || !stateRecord.serviceUrl) {
      return reply.status(404).send({
        success: false,
        message: `The marketplace for ${stateRecord.stateName} (${resolvedStateCode}) is coming soon. Backend service is not active yet.`,
        status: 'COMING_SOON',
        timestamp: new Date().toISOString()
      });
    }

    const user = authenticateOptional(request);
    const signedHeaders = createSignedHeaders(user);

    // Target URL
    const targetUrl = `${stateRecord.serviceUrl}/api/v1${subPath}`;

    const headers: Record<string, string> = {
      'content-type': 'application/json',
      ...signedHeaders
    };

    if (request.headers.authorization) {
      headers['authorization'] = request.headers.authorization;
    }

    try {
      const fetchOptions: RequestInit = {
        method: request.method,
        headers,
        signal: AbortSignal.timeout(8000)
      };

      if (['POST', 'PUT', 'PATCH'].includes(request.method) && request.body) {
        fetchOptions.body = JSON.stringify(request.body);
      }

      const res = await fetch(targetUrl, fetchOptions);
      const contentType = res.headers.get('content-type') || 'application/json';
      const bodyText = await res.text();

      reply.status(res.status);
      reply.header('content-type', contentType);
      return reply.send(bodyText);
    } catch (err: any) {
      return reply.status(503).send({
        success: false,
        message: `The ${stateRecord.stateName} State Marketplace backend is temporarily unreachable.`,
        error: {
          code: 'STATE_SERVICE_UNAVAILABLE',
          targetState: resolvedStateCode,
          details: err.name === 'TimeoutError' ? 'Gateway timeout (service took too long to respond)' : 'Connection refused'
        },
        timestamp: new Date().toISOString()
      });
    }
  };

  fastify.all('/api/v1/odisha', handleProxy);
  fastify.all('/api/v1/odisha/*', handleProxy);
  fastify.all('/api/v1/states/:stateCode/*', handleProxy);
}
