import { User } from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess, sendPaginated } from '../utils/response.js';
import { ROLES } from '../constants/index.js';

/**
 * POST /api/v1/admin/users
 * Create a staff user (manager/team_leader/agent) within the company
 */
const createUser = asyncHandler(async (req, res) => {
  const { name, email, password, phone, role, profileImage } = req.body;

  // Managers cannot create other managers
  if (req.userRole === ROLES.TEAM_LEADER && role === ROLES.COMPANY_MANAGER) {
    throw ApiError.forbidden('Team leaders cannot create company managers');
  }

  const existing = await User.findOne({ companyId: req.companyId, email });
  if (existing) {
    throw ApiError.conflict('User with this email already exists in this company');
  }

  const user = await User.create({
    companyId: req.companyId,
    name,
    email,
    passwordHash: password,
    phone: phone || null,
    role,
    profileImage: profileImage || null,
  });

  sendSuccess(res, { user: user.toJSON() }, 'User created successfully', 201);
});

/**
 * GET /api/v1/admin/users
 * List users in the company
 */
const listUsers = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, role, isActive, search } = req.query;

  const filter = { companyId: req.companyId };
  if (role) filter.role = role;
  if (isActive !== undefined) filter.isActive = isActive === 'true';
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }

  const total = await User.countDocuments(filter);
  const users = await User.find(filter)
    .sort({ createdAt: -1 })
    .skip((parseInt(page) - 1) * parseInt(limit))
    .limit(parseInt(limit))
    .select('-passwordHash');

  sendPaginated(res, users, {
    page: parseInt(page),
    limit: parseInt(limit),
    total,
    pages: Math.ceil(total / parseInt(limit)),
  });
});

/**
 * GET /api/v1/admin/users/:id
 * Get a single user
 */
const getUser = asyncHandler(async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, companyId: req.companyId })
    .select('-passwordHash');
  if (!user) throw ApiError.notFound('User not found');
  sendSuccess(res, { user });
});

/**
 * PATCH /api/v1/admin/users/:id
 * Update a user
 */
const updateUser = asyncHandler(async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!user) throw ApiError.notFound('User not found');

  const allowed = ['name', 'phone', 'role', 'isActive', 'profileImage'];
  allowed.forEach((field) => {
    if (req.body[field] !== undefined) {
      user[field] = req.body[field];
    }
  });

  await user.save();
  sendSuccess(res, { user: user.toJSON() }, 'User updated successfully');
});

/**
 * DELETE /api/v1/admin/users/:id
 * Soft-delete (deactivate) a user
 */
const deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!user) throw ApiError.notFound('User not found');

  user.isActive = false;
  await user.save();
  sendSuccess(res, null, 'User deactivated successfully');
});

export { createUser, listUsers, getUser, updateUser, deleteUser };
