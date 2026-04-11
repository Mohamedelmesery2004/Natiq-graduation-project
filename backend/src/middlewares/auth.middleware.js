import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import { User, Company } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { RBAC_MATRIX, ROLES } from '../constants/index.js';

/**
 * protect - JWT authentication middleware
 * Verifies token, attaches user and companyId to request
 */
const protect = asyncHandler(async (req, res, next) => {
  let token;

  // Check Authorization header
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    throw ApiError.unauthorized('Access denied. No token provided.');
  }

  // Verify token
  const decoded = jwt.verify(token, config.jwt.secret);

  // Find user
  const user = await User.findById(decoded.id).select('-passwordHash');
  if (!user) {
    throw ApiError.unauthorized('User belonging to this token no longer exists.');
  }

  if (!user.isActive) {
    throw ApiError.unauthorized('User account is deactivated.');
  }

  // Attach to request
  req.user = user;
  req.userId = user._id;
  req.companyId = user.companyId;
  req.userRole = user.role;

  next();
});

/**
 * tenantIsolation - Ensures tenant-scoped access
 * Injects req.companyId and validates company exists and is active
 * For platform_super_admin: allows explicit companyId via query/body
 */
const tenantIsolation = asyncHandler(async (req, res, next) => {
  // Platform super admin can specify companyId explicitly
  if (req.userRole === ROLES.PLATFORM_SUPER_ADMIN) {
    const explicitCompanyId = req.query?.companyId || req.body?.companyId;
    if (explicitCompanyId) {
      const company = await Company.findById(explicitCompanyId);
      if (!company) {
        throw ApiError.notFound('Company not found');
      }
      req.companyId = company._id;
    }
    // Super admin can proceed without companyId for platform-level operations
    return next();
  }

  // For all other roles, companyId must exist
  if (!req.companyId) {
    throw ApiError.forbidden('Tenant context is missing.');
  }

  // Verify company is active
  const company = await Company.findById(req.companyId);
  if (!company || !company.isActive) {
    throw ApiError.forbidden('Company is inactive or does not exist.');
  }

  next();
});

/**
 * requirePermission - RBAC permission check
 * @param {string} resource - The resource to check (e.g., 'tickets')
 * @param {string} action - The action to check (e.g., 'read')
 */
const requirePermission = (resource, action) => {
  return (req, res, next) => {
    const role = req.userRole;
    if (!role) {
      throw ApiError.unauthorized('No role found for user.');
    }

    const permissions = RBAC_MATRIX[role];
    if (!permissions) {
      throw ApiError.forbidden('No permissions defined for this role.');
    }

    const resourcePermissions = permissions[resource];
    if (!resourcePermissions || !resourcePermissions.includes(action)) {
      throw ApiError.forbidden(
        `Access denied. Role '${role}' does not have '${action}' permission on '${resource}'.`
      );
    }

    next();
  };
};

/**
 * allowRoles - Simple role-based check (alternative to full RBAC)
 * @param  {...string} roles - Allowed roles
 */
const allowRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.userRole || !roles.includes(req.userRole)) {
      throw ApiError.forbidden(
        `Access denied. Required roles: ${roles.join(', ')}`
      );
    }
    next();
  };
};

/**
 * Generate JWT token
 */
const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      companyId: user.companyId,
      role: user.role,
    },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
};

export {
  protect,
  tenantIsolation,
  requirePermission,
  allowRoles,
  generateToken,
};
