import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { FastifyRequest } from 'fastify';
import { config } from './config.js';
import { UserRecord } from './types.js';
import { centralStore } from './store.js';

export interface TokenPayload {
  userId: string;
  email: string;
  role: string;
  primaryState: string;
  fullName: string;
}

export function generateTokens(user: UserRecord) {
  const payload: TokenPayload = {
    userId: user.id,
    email: user.email,
    role: user.role,
    primaryState: user.primaryState,
    fullName: user.fullName
  };

  const accessToken = jwt.sign(payload, config.jwtSecret, { expiresIn: '24h' });
  const refreshToken = jwt.sign({ userId: user.id }, config.jwtSecret, { expiresIn: '7d' });

  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresIn: 86400
  };
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, config.jwtSecret) as TokenPayload;
  } catch {
    return null;
  }
}

export function authenticate(req: FastifyRequest): UserRecord {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    const error: any = new Error('Authentication token required');
    error.statusCode = 401;
    throw error;
  }

  const token = authHeader.substring(7);
  const payload = verifyToken(token);
  if (!payload || !payload.userId) {
    const error: any = new Error('Invalid or expired authentication token');
    error.statusCode = 401;
    throw error;
  }

  const user = centralStore.findUserById(payload.userId);
  if (!user || user.status === 'SUSPENDED') {
    const error: any = new Error('User not found or suspended');
    error.statusCode = 401;
    throw error;
  }

  return user;
}

export function authenticateOptional(req: FastifyRequest): UserRecord | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.substring(7);
  const payload = verifyToken(token);
  if (!payload || !payload.userId) {
    return null;
  }

  return centralStore.findUserById(payload.userId) || null;
}

export function requireSuperAdmin(user: UserRecord) {
  if (user.role !== 'SUPER_ADMIN') {
    const error: any = new Error('Access denied: Super Administrator privileges required.');
    error.statusCode = 403;
    throw error;
  }
}

export function requireAdmin(user: UserRecord) {
  if (user.role !== 'SUPER_ADMIN' && user.role !== 'STATE_ADMIN') {
    const error: any = new Error('Access denied: Administrator privileges required.');
    error.statusCode = 403;
    throw error;
  }
}

export function isStudentEmail(email: string): boolean {
  if (!email || !email.includes('@')) return false;
  const domain = email.split('@')[1].toLowerCase().trim();
  const educationalTlds = ['.edu', '.ac.in', '.edu.in', '.college', '.university', '.institute'];
  return educationalTlds.some(ext => domain.endsWith(ext));
}

export { bcrypt };
