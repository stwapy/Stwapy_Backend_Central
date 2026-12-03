import crypto from 'crypto';
import { config } from './config.js';
import { UserRecord } from './types.js';

export function createSignedHeaders(user: UserRecord | null): Record<string, string> {
  const timestamp = Date.now().toString();
  const userId = user ? user.id : 'anonymous';
  const userRole = user ? user.role : 'ANONYMOUS';
  const userState = user && user.primaryState ? user.primaryState : '';
  const userEmail = user && user.email ? user.email : '';

  const payload = `${timestamp}:${userId}:${userRole}:${userState}`;
  const signature = crypto
    .createHmac('sha256', config.internalServiceSecret)
    .update(payload, 'utf8')
    .digest('hex');

  return {
    'x-stwapy-signature': signature,
    'x-stwapy-timestamp': timestamp,
    'x-stwapy-user-id': userId,
    'x-stwapy-user-role': userRole,
    'x-stwapy-user-state': userState,
    'x-stwapy-user-email': userEmail
  };
}
