import { User, Company } from '../models/index.js';
import { generateToken } from '../middlewares/auth.middleware.js';
import { ROLES } from '../constants/index.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

/**
 * POST /api/v1/auth/register
 * Customer self-registration (scoped to a company by slug)
 */
const register = asyncHandler(async (req, res) => {
  const { companySlug, name, email, password, phone } = req.body;

  // Find company by slug
  const company = await Company.findOne({ slug: companySlug, isActive: true });
  if (!company) {
    throw ApiError.notFound('Company not found or inactive');
  }

  // Check if user already exists in this company
  const existingUser = await User.findOne({ companyId: company._id, email });
  if (existingUser) {
    throw ApiError.conflict('User with this email already exists in this company');
  }

  // Create customer user
  const user = await User.create({
    companyId: company._id,
    name,
    email,
    passwordHash: password,
    phone: phone || null,
    role: ROLES.CUSTOMER,
  });

  const token = generateToken(user);

  sendSuccess(
    res,
    {
      user: user.toJSON(),
      token,
    },
    'Registration successful',
    201
  );
});

/**
 * POST /api/v1/auth/login
 * Login for any role
 */
const login = asyncHandler(async (req, res) => {
  const { email, password, companySlug } = req.body;

  // Find company
  const company = await Company.findOne({ slug: companySlug });
  if (!company) {
    throw ApiError.notFound('Company not found');
  }

  // Find user (include passwordHash for comparison)
  const user = await User.findOne({ companyId: company._id, email });
  if (!user) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  if (!user.isActive) {
    throw ApiError.unauthorized('Account is deactivated');
  }

  // Compare password
  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  // Update last login
  user.lastLogin = new Date();
  await user.save();

  const token = generateToken(user);

  sendSuccess(res, {
    user: user.toJSON(),
    token,
  }, 'Login successful');
});

/**
 * GET /api/v1/auth/me
 * Get current user profile
 */
const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId).populate('companyId', 'name slug');
  sendSuccess(res, { user });
});

export { register, login, getMe };
