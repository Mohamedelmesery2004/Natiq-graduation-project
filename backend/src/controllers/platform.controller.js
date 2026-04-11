import { Company, User } from '../models/index.js';
import slugify from 'slugify';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess, sendPaginated } from '../utils/response.js';
import { ROLES } from '../constants/index.js';

/**
 * POST /api/v1/platform/companies
 * Create a new company (platform super admin)
 */
const createCompany = asyncHandler(async (req, res) => {
  const { name, slug, industry, channelsConfig, settings } = req.body;

  const companySlug = slug || slugify(name, { lower: true, strict: true });

  // Check uniqueness
  const existing = await Company.findOne({ slug: companySlug });
  if (existing) {
    throw ApiError.conflict('A company with this slug already exists');
  }

  const company = await Company.create({
    name,
    slug: companySlug,
    industry,
    channelsConfig,
    settings,
  });

  sendSuccess(res, { company }, 'Company created successfully', 201);
});

/**
 * GET /api/v1/platform/companies
 * List all companies (platform super admin)
 */
const listCompanies = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, isActive, search } = req.query;

  const filter = {};
  if (isActive !== undefined) filter.isActive = isActive === 'true';
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { slug: { $regex: search, $options: 'i' } },
    ];
  }

  const total = await Company.countDocuments(filter);
  const companies = await Company.find(filter)
    .sort({ createdAt: -1 })
    .skip((parseInt(page) - 1) * parseInt(limit))
    .limit(parseInt(limit));

  sendPaginated(res, companies, {
    page: parseInt(page),
    limit: parseInt(limit),
    total,
    pages: Math.ceil(total / parseInt(limit)),
  });
});

/**
 * GET /api/v1/platform/companies/:id
 * Get a single company
 */
const getCompany = asyncHandler(async (req, res) => {
  const company = await Company.findById(req.params.id);
  if (!company) throw ApiError.notFound('Company not found');

  // Count users per role
  const userCounts = await User.aggregate([
    { $match: { companyId: company._id } },
    { $group: { _id: '$role', count: { $sum: 1 } } },
  ]);

  sendSuccess(res, { company, userCounts });
});

/**
 * PATCH /api/v1/platform/companies/:id
 * Update a company
 */
const updateCompany = asyncHandler(async (req, res) => {
  const company = await Company.findById(req.params.id);
  if (!company) throw ApiError.notFound('Company not found');

  const allowed = ['name', 'industry', 'channelsConfig', 'settings', 'isActive'];
  allowed.forEach((field) => {
    if (req.body[field] !== undefined) {
      company[field] = req.body[field];
    }
  });

  await company.save();
  sendSuccess(res, { company }, 'Company updated successfully');
});

/**
 * POST /api/v1/platform/companies/:id/initial-admin
 * Create the first company_manager for a company (platform super admin)
 */
const createInitialAdmin = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  const company = await Company.findById(req.params.id);
  if (!company) throw ApiError.notFound('Company not found');

  const existing = await User.findOne({ companyId: company._id, email });
  if (existing) throw ApiError.conflict('User with this email already exists');

  const user = await User.create({
    companyId: company._id,
    name,
    email,
    passwordHash: password,
    role: ROLES.COMPANY_MANAGER,
  });

  sendSuccess(res, { user: user.toJSON() }, 'Company manager created', 201);
});

export {
  createCompany,
  listCompanies,
  getCompany,
  updateCompany,
  createInitialAdmin,
};
