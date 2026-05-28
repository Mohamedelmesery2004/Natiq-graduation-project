import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    ArrowRightOnRectangleIcon,
    ClipboardDocumentCheckIcon,
    KeyIcon,
    MagnifyingGlassIcon,
    ShieldCheckIcon,
    Squares2X2Icon,
    UserCircleIcon,
    UserGroupIcon,
    UsersIcon
} from '@heroicons/react/24/outline';
import UsersManagement from '../Users';
import RolesManagement from '../Roles';
import CompaniesManagement from '../Companies';
import RolePermissions from '../RolePermissions';
import PermissionsManagement from '../Permissions';
import AuditLogs from '../AuditLogs';
import { managementApi } from '../../services/managementApi';
import logo from '../../assets/logo.png';
import '../NatiqDashboard/NatiqDashboard.css';
import './Dashboard.css';

const MANAGER_NAV = [
    { key: 'overview',         label: 'Overview',         icon: Squares2X2Icon },
    { key: 'users',            label: 'Users',            icon: UsersIcon },
    { key: 'roles',            label: 'Roles',            icon: ShieldCheckIcon },
    { key: 'permissions',      label: 'Permissions',      icon: KeyIcon },
    { key: 'role_permissions', label: 'Role Permissions', icon: ClipboardDocumentCheckIcon },
    { key: 'audit_logs',       label: 'Audit Logs',       icon: UserGroupIcon },
    { key: 'profile',          label: 'My Profile',       icon: UserCircleIcon },
];

const ADMIN_EXTRA_NAV = [{ key: 'companies', label: 'Companies', icon: UserGroupIcon }];

const GENERAL_KEYS = [{ key: 'logout', label: 'Logout', icon: ArrowRightOnRectangleIcon }];

function readStoredUser() {
    try { return JSON.parse(localStorage.getItem('agent_user') || '{}'); }
    catch { return {}; }
}

function titleForTab(tab) {
    const map = {
        overview: 'Manager Command Center',
        users: 'Users Management',
        roles: 'Roles Management',
        permissions: 'Permissions Management',
        role_permissions: 'Role-Permissions Matrix',
        audit_logs: 'Audit Logs',
        profile: 'My Profile',
        companies: 'Companies',
    };
    return map[tab] || 'Dashboard';
}

function Dashboard() {
    const navigate = useNavigate();
    const storedUser = readStoredUser();
    const managerMode = storedUser.role === 'company_manager';
    const navLinks = managerMode ? MANAGER_NAV : [...ADMIN_EXTRA_NAV, ...MANAGER_NAV];
    const [activeNav, setActiveNav] = useState('overview');
    const [overview, setOverview] = useState(null);
    const [overviewLoading, setOverviewLoading] = useState(true);

    useEffect(() => {
        managementApi.getOverview()
            .then(setOverview)
            .catch((err) => console.error('[Overview]', err))
            .finally(() => setOverviewLoading(false));
    }, []);

    const overviewStats = useMemo(() => {
        const kpis = overview?.kpis ?? {};
        return [
            {
                title: 'Total Users',
                value: overviewLoading ? '—' : String(overview?.totalUsers ?? 0),
                sub: 'Active accounts in your company',
            },
            {
                title: 'Open Tickets',
                value: overviewLoading ? '—' : String(kpis.openTickets ?? 0),
                sub: overviewLoading ? '' : `${kpis.inProgressTickets ?? 0} in progress · ${kpis.resolvedTickets ?? 0} resolved`,
            },
            {
                title: 'Active Sessions',
                value: overviewLoading ? '—' : String(kpis.activeSessions ?? 0),
                sub: overviewLoading ? '' : `${kpis.totalSessions ?? 0} total chat sessions`,
            },
            {
                title: 'Avg Response',
                value: overviewLoading ? '—' : `${kpis.avgFirstResponseTime ?? 0}m`,
                sub: overviewLoading ? '' : `Avg resolution: ${kpis.avgResolutionTime ?? 0}m`,
            },
        ];
    }, [overview, overviewLoading]);

    function logout() {
        localStorage.removeItem('agent_token');
        localStorage.removeItem('agent_user');
        navigate('/');
    }

    const renderOverview = () => (
        <div className="mgr-overview">
            <section className="mgr-hero">
                <div>
                    <h2>Welcome back, {storedUser.name || 'Manager'}</h2>
                    <p>Everything you need to manage access control, users, and operations in one place.</p>
                </div>
            </section>

            <section className="mgr-kpi-grid">
                {overviewStats.map((card) => (
                    <article key={card.title} className="mgr-kpi-card">
                        <p className="mgr-kpi-label">{card.title}</p>
                        <p className="mgr-kpi-value" style={overviewLoading ? { opacity: 0.3 } : {}}>{card.value}</p>
                        <p className="mgr-kpi-sub">{card.sub}</p>
                    </article>
                ))}
            </section>

            <section className="mgr-panels-grid">
                <article className="mgr-panel">
                    <h3>Quick Actions</h3>
                    <button className="mgr-quick-btn" onClick={() => setActiveNav('users')}>Manage users</button>
                    <button className="mgr-quick-btn" onClick={() => setActiveNav('roles')}>Adjust roles</button>
                    <button className="mgr-quick-btn" onClick={() => setActiveNav('permissions')}>Review permissions</button>
                    <button className="mgr-quick-btn" onClick={() => setActiveNav('audit_logs')}>Open audit logs</button>
                </article>
                <article className="mgr-panel">
                    <h3>Manager Checklist</h3>
                    <ul className="mgr-checklist">
                        <li>Review new users and role assignments daily.</li>
                        <li>Verify permission changes before publishing.</li>
                        <li>Check audit logs for unusual activity.</li>
                        <li>Keep role-permission mappings minimal and secure.</li>
                    </ul>
                </article>
            </section>
        </div>
    );

    const renderProfile = () => {
        const initials = (storedUser.name || 'MU').split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
        return (
            <div className="mgr-profile-card">
                <div className="mgr-profile-avatar">{initials}</div>
                <h2>{storedUser.name || 'Manager User'}</h2>
                <p>{storedUser.email || 'No email available'}</p>
                <div className="mgr-profile-grid">
                    <div><span>Role</span><strong>{storedUser.role || 'N/A'}</strong></div>
                    <div><span>Company</span><strong>{storedUser.companyId || 'Assigned'}</strong></div>
                </div>
            </div>
        );
    };

    const renderContent = () => {
        if (activeNav === 'overview')         return renderOverview();
        if (activeNav === 'users')            return <UsersManagement />;
        if (activeNav === 'roles')            return <RolesManagement />;
        if (activeNav === 'permissions')      return <PermissionsManagement />;
        if (activeNav === 'role_permissions') return <RolePermissions />;
        if (activeNav === 'audit_logs')       return <AuditLogs />;
        if (activeNav === 'profile')          return renderProfile();
        if (activeNav === 'companies')        return <CompaniesManagement />;
        return null;
    };

    const userInitials = (storedUser.name || 'MU').split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();

    return (
        <div className="cd-layout">
            {/* ── Sidebar ── */}
            <aside className="cd-sidebar">
                <div className="cd-sidebar-logo" style={{ cursor: 'pointer' }} onClick={() => setActiveNav('overview')}>
                    <img src={logo} alt="NATIQ" />
                </div>
                <nav className="cd-sidebar-nav">
                    <p className="cd-nav-label">Menu</p>
                    <ul className="cd-nav-list">
                        {navLinks.map(({ key, label, icon: Icon }) => (
                            <li
                                key={key}
                                className={`cd-nav-item${activeNav === key ? ' cd-nav-active' : ''}`}
                                onClick={() => setActiveNav(key)}
                            >
                                <Icon className="cd-nav-icon" />
                                <span className="cd-nav-text">{label}</span>
                            </li>
                        ))}
                    </ul>
                    <p className="cd-nav-label">General</p>
                    <ul className="cd-nav-list">
                        {GENERAL_KEYS.map(({ key, label, icon: Icon }) => (
                            <li
                                key={key}
                                className="cd-nav-item"
                                onClick={key === 'logout' ? logout : () => setActiveNav(key)}
                            >
                                <Icon className="cd-nav-icon" />
                                <span className="cd-nav-text">{label}</span>
                            </li>
                        ))}
                    </ul>
                </nav>
            </aside>

            {/* ── Right Panel ── */}
            <div className="cd-right-panel">
                <header className="cd-topbar">
                    <div className="cd-topbar-left">
                        <div className="cd-search-wrap">
                            <MagnifyingGlassIcon className="cd-search-icon" />
                            <input className="cd-search" type="text" placeholder="Search" />
                        </div>
                    </div>
                    <div className="cd-topbar-actions">
                        <div className="cd-user-info">
                            <div className="cd-avatar">{userInitials}</div>
                            <div className="cd-user-text">
                                <span className="cd-user-name">{storedUser.name || 'Manager'}</span>
                                <span className="cd-user-email">{managerMode ? 'Company Manager' : 'Platform Admin'}</span>
                            </div>
                        </div>
                    </div>
                </header>
                <main className="cd-main mgr-content">{renderContent()}</main>
            </div>
        </div>
    );
}

export default Dashboard;
