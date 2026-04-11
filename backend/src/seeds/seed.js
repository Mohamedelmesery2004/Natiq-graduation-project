/**
 * Natiq Platform - Seed Script
 * Creates a demo telecom company with all roles and sample knowledge base items
 *
 * Run: npm run seed
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '../../.env') });

import { Company, User, KnowledgeItem } from '../models/index.js';
import { ROLES, KNOWLEDGE_TYPE } from '../constants/index.js';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/natiq';

const seed = async () => {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to MongoDB');

    // Clear existing data
    await Promise.all([
      Company.deleteMany({}),
      User.deleteMany({}),
      KnowledgeItem.deleteMany({}),
    ]);
    console.log('Cleared existing data');

    // ==========================================
    // 1. Create Demo Telecom Company
    // ==========================================
    const company = await Company.create({
      name: 'Natiq',
      slug: 'natiq',
      industry: 'telecom',
      channelsConfig: {
        telegram: { isActive: true },
        whatsapp: { isActive: true },
        webChat: { isActive: true },
      },
      settings: {
        aiEnabled: true,
        escalationThreshold: 0.5,
        maxSessionMessages: 50,
      },
    });
    console.log(`Company created: ${company.name} (${company.slug})`);

    // ==========================================
    // 2. Create Platform Super Admin
    // ==========================================
    const superAdmin = await User.create({
      companyId: company._id,
      name: 'Platform Admin',
      email: 'admin@natiq.io',
      passwordHash: 'admin123',
      role: ROLES.PLATFORM_SUPER_ADMIN,
    });
    console.log(`Super Admin: ${superAdmin.email} / admin123`);

    // ==========================================
    // 3. Create Company Staff
    // ==========================================
    const manager = await User.create({
      companyId: company._id,
      name: 'Ahmad Al-Manager',
      email: 'manager@natiq.com',
      passwordHash: 'manager123',
      role: ROLES.COMPANY_MANAGER,
    });
    console.log(`Company Manager: ${manager.email} / manager123`);

    const teamLeader = await User.create({
      companyId: company._id,
      name: 'Sara Team-Leader',
      email: 'teamlead@natiq.com',
      passwordHash: 'teamlead123',
      role: ROLES.TEAM_LEADER,
    });
    console.log(`Team Leader: ${teamLeader.email} / teamlead123`);

    const agent1 = await User.create({
      companyId: company._id,
      name: 'Omar Agent',
      email: 'omar@natiq.com',
      passwordHash: 'agent123',
      role: ROLES.AGENT,
    });
    console.log(`Agent: ${agent1.email} / agent123`);

    const agent2 = await User.create({
      companyId: company._id,
      name: 'Fatima Agent',
      email: 'fatima@natiq.com',
      passwordHash: 'agent123',
      role: ROLES.AGENT,
    });
    console.log(`Agent: ${agent2.email} / agent123`);

    // ==========================================
    // 4. Create Customer
    // ==========================================
    const customer = await User.create({
      companyId: company._id,
      name: 'Khaled Customer',
      email: 'khaled@example.com',
      passwordHash: 'customer123',
      phone: '+964770123456',
      role: ROLES.CUSTOMER,
    });
    console.log(`Customer: ${customer.email} / customer123`);

    // ==========================================
    // 5. Create Knowledge Base Items
    // ==========================================
    const knowledgeItems = [
      {
        companyId: company._id,
        type: KNOWLEDGE_TYPE.PACKAGE,
        title: 'Natiq 50 - Basic Internet Package',
        subtitle: '50 Mbps Download Speed',
        content:
          'Natiq 50 is our entry-level broadband package offering 50 Mbps download speed and 25 Mbps upload speed. Price: $25/month. Includes unlimited data usage, free installation, and 24/7 customer support. Contract: 12 months minimum. Early termination fee: $50.',
        features: ['50 Mbps download', '25 Mbps upload', 'Unlimited data', 'Free installation', '24/7 support'],
        slug: 'natiq-50',
      },
      {
        companyId: company._id,
        type: KNOWLEDGE_TYPE.PACKAGE,
        title: 'Natiq 100 - Standard Internet Package',
        subtitle: '100 Mbps Download Speed',
        content:
          'Natiq 100 is our most popular package with 100 Mbps download speed and 50 Mbps upload speed. Price: $40/month. Includes unlimited data, free Wi-Fi router, free installation, priority support, and a free static IP. Contract: 12 months minimum.',
        features: ['100 Mbps download', '50 Mbps upload', 'Unlimited data', 'Free Wi-Fi router', 'Static IP', 'Priority support'],
        slug: 'natiq-100',
      },
      {
        companyId: company._id,
        type: KNOWLEDGE_TYPE.PACKAGE,
        title: 'Natiq 200 - Premium Internet Package',
        subtitle: '200 Mbps Download Speed',
        content:
          'Natiq 200 is our premium fiber optic package with 200 Mbps download and 100 Mbps upload. Price: $65/month. Includes unlimited data, premium Wi-Fi 6 router, free installation, dedicated account manager, and VIP support with 1-hour response guarantee.',
        features: ['200 Mbps download', '100 Mbps upload', 'Wi-Fi 6 router', 'Dedicated account manager', 'VIP 1-hour response'],
        slug: 'natiq-200',
      },
      {
        companyId: company._id,
        type: KNOWLEDGE_TYPE.FAQ,
        title: 'How to pay my bill?',
        content:
          'You can pay your Natiq bill through several methods: 1) Online portal at pay.natiq.com using credit/debit card, 2) Mobile app (iOS and Android), 3) Bank transfer to account: IQ123-NATIQ-456, 4) Cash payment at any authorized dealer. Payment is due on the 1st of each month. Late payment fee: $5 after 15 days.',
        features: ['Online portal', 'Mobile app', 'Bank transfer', 'Cash at dealer'],
        slug: 'how-to-pay-bill',
      },
      {
        companyId: company._id,
        type: KNOWLEDGE_TYPE.FAQ,
        title: 'How to upgrade my package?',
        content:
          'To upgrade your Natiq package: 1) Log in to your account at my.natiq.com, 2) Go to "My Package" section, 3) Click "Upgrade" and select your new package, 4) Confirm and the upgrade will be applied within 24 hours. Alternatively, you can call our support at 0800-NATIQ or visit any branch. Upgrade is free, but the new price starts from the next billing cycle.',
        features: ['Online upgrade', 'Call support', 'Visit branch', 'Free upgrade'],
        slug: 'how-to-upgrade',
      },
      {
        companyId: company._id,
        type: KNOWLEDGE_TYPE.FAQ,
        title: 'Internet is slow - Troubleshooting',
        content:
          'If your internet is slow, try these steps: 1) Restart your router (unplug for 30 seconds), 2) Check if other devices also experience slowness, 3) Run a speed test at speedtest.natiq.com, 4) Check for firmware updates on your router, 5) Make sure no one is downloading large files. If the issue persists, contact our technical support team who can run remote diagnostics on your connection.',
        features: ['Restart router', 'Speed test', 'Firmware update', 'Remote diagnostics'],
        slug: 'internet-slow-troubleshooting',
      },
      {
        companyId: company._id,
        type: KNOWLEDGE_TYPE.POLICY,
        title: 'Refund Policy',
        content:
          'Natiq Refund Policy: If you experience a service outage lasting more than 24 consecutive hours, you are eligible for a pro-rated credit on your next bill. To request a refund: 1) Submit a ticket via our support channels, 2) Our team will verify the outage, 3) Credit will be applied within 2 billing cycles. Installation fee refund: Available within 14 days if service quality does not meet the advertised speed (tested at customer premises).',
        slug: 'refund-policy',
      },
      {
        companyId: company._id,
        type: KNOWLEDGE_TYPE.POLICY,
        title: 'Service Level Agreement',
        content:
          'Natiq guarantees 99.5% network uptime. Scheduled maintenance windows: Tuesday 2-4 AM. We guarantee minimum 80% of advertised download speed during peak hours (6-11 PM). If we fail to meet these SLAs, customers can request compensation through our support channels.',
        slug: 'service-level-agreement',
      },
      {
        companyId: company._id,
        type: KNOWLEDGE_TYPE.COMPLAINT_FLOW,
        title: 'Billing Dispute Resolution Process',
        content:
          'If you believe there is an error on your bill: 1) Contact our billing support via any channel, 2) A billing specialist will review your account within 24 hours, 3) If an error is found, a credit will be applied immediately, 4) If you disagree with the resolution, you can escalate to a supervisor by requesting "escalation". Billing disputes must be raised within 60 days of the bill date.',
        slug: 'billing-dispute-resolution',
      },
      {
        companyId: company._id,
        type: KNOWLEDGE_TYPE.COMPLAINT_FLOW,
        title: 'Network Complaint Escalation Process',
        content:
          'For network-related complaints: Level 1 - AI assistant provides immediate troubleshooting. Level 2 - If unresolved, a support ticket is created and assigned to a technical agent within 2 hours. Level 3 - If still unresolved after 24 hours, the ticket is escalated to the network engineering team. Level 4 - For outages affecting multiple customers, an incident is declared with hourly status updates.',
        slug: 'network-complaint-escalation',
      },
    ];

    const created = await KnowledgeItem.insertMany(knowledgeItems);
    console.log(`\nCreated ${created.length} knowledge base items`);

    // ==========================================
    // Summary
    // ==========================================
    console.log('\n==========================================');
    console.log('  SEED COMPLETE');
    console.log('==========================================');
    console.log(`\nCompany: ${company.name} (slug: ${company.slug})`);
    console.log('\nTest Accounts:');
    console.log('  Super Admin:  admin@natiq.io / admin123');
    console.log('  Manager:      manager@natiq.com / manager123');
    console.log('  Team Leader:  teamlead@natiq.com / teamlead123');
    console.log('  Agent (Omar): omar@natiq.com / agent123');
    console.log('  Agent (Fatima): fatima@natiq.com / agent123');
    console.log('  Customer:     khaled@example.com / customer123');
    console.log('\nKnowledge Base: 10 items (3 packages, 3 FAQs, 2 policies, 2 complaint flows)');
    console.log('\nNext steps:');
    console.log('  1. npm run dev');
    console.log('  2. Login: POST /api/v1/auth/login { email, password, companySlug: "natiq" }');
    console.log('  3. Sync embeddings: POST /api/v1/admin/embeddings/sync');
    console.log('  4. Start chatting: POST /api/v1/chat/sessions + POST /api/v1/chat/sessions/:id/messages');
    console.log('==========================================\n');

    process.exit(0);
  } catch (error) {
    console.error('Seed error:', error);
    process.exit(1);
  }
};

seed();
