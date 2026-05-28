import { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer } from 'recharts';
import { teamLeaderApi } from "../../services/teamLeaderApi";
import { agentApi } from "../../services/agentApi";
import { resolveMediaUrl } from "../../utils/mediaUrl";
import {
    Squares2X2Icon, UserGroupIcon, QueueListIcon, ArrowTopRightOnSquareIcon,
    ArrowUpRightIcon, ChevronDownIcon, StarIcon, TicketIcon, PhoneIcon,
    ChatBubbleLeftRightIcon, MagnifyingGlassIcon, SparklesIcon, PlayCircleIcon,
    Cog6ToothIcon, ArrowRightOnRectangleIcon,
} from "@heroicons/react/24/outline";
import { StarIcon as StarSolid } from "@heroicons/react/24/solid";
import logo from "../../assets/logo.png";
import "../NatiqDashboard/NatiqDashboard.css";

function getAgentUser() {
    try {
        const raw = localStorage.getItem("agent_user");
        if (raw) {
            const u = JSON.parse(raw);
            const nameParts = (u.name || "Supervisor").split(" ");
            const initials = nameParts.map((p) => p[0]).join("").toUpperCase().slice(0, 2);
            return { name: u.name || "Supervisor", email: u.email || "", initials, avatar: u.profileImage || null, id: u._id || u.id || null };
        }
    } catch (e) { }
    return { name: "Supervisor", email: "", initials: "SV", avatar: null, id: null };
}

const MENU_KEYS = [
    { key: "Dashboard", Icon: Squares2X2Icon },
    { key: "Team", Icon: UserGroupIcon },
    { key: "Queue", Icon: QueueListIcon },
    { key: "Tickets", Icon: TicketIcon },
    { key: "Calls", Icon: PhoneIcon },
    { key: "Analytics", Icon: ArrowUpRightIcon },
];
const GENERAL_KEYS = [
    { key: "Settings", Icon: Cog6ToothIcon },
    { key: "Logout", Icon: ArrowRightOnRectangleIcon },
];
const PERIOD_OPTIONS = ["Monthly", "Weekly", "Yearly"];

function PeriodDropdown({ value, onChange }) {
    const [open, setOpen] = useState(false);
    return (
        <div className="cd-period-wrap">
            <span className="cd-sort-label" onClick={() => setOpen((o) => !o)}>
                Sort by: <strong>{value}</strong> <ChevronDownIcon className="cd-chevron-xs" />
            </span>
            {open && (
                <div className="cd-period-dropdown">
                    {PERIOD_OPTIONS.map((o) => (
                        <div key={o} className={`cd-period-option${value === o ? " cd-period-active" : ""}`}
                            onClick={() => { onChange(o); setOpen(false); }}>{o}</div>
                    ))}
                </div>
            )}
        </div>
    );
}

function StatCardLight({ title, value, note, badge }) {
    return (
        <div className="cd-stat-card">
            <div className="cd-stat-card-header">
                <p className="cd-stat-title">{title}</p>
                <div className="cd-stat-header-right"><span className="cd-stat-ext-link"><ArrowTopRightOnSquareIcon className="cd-ext-icon" /></span></div>
            </div>
            <p className="cd-stat-value">{value}</p>
            <p className="cd-stat-note">{badge !== undefined && <span className="cd-note-badge">{badge}</span>} {note}</p>
        </div>
    );
}

function StatCardDark({ title, value, note, badge }) {
    return (
        <div className="cd-stat-card cd-stat-card-dark">
            <div className="cd-stat-card-header">
                <p className="cd-stat-title">{title}</p>
                <div className="cd-stat-header-right"><span className="cd-stat-ext-link"><ArrowTopRightOnSquareIcon className="cd-ext-icon" /></span></div>
            </div>
            <p className="cd-stat-value">{value}</p>
            <p className="cd-stat-note">{badge !== undefined && <span className="cd-note-badge cd-note-badge-lime">{badge}</span>} {note}</p>
        </div>
    );
}

function DashboardView({ dashboardData, loading }) {
    const tlUser = getAgentUser();
    const [period, setPeriod] = useState("Monthly");
    const data = dashboardData?.dashboard || {};
    const kpis = data.kpis || {};
    const uiKpis = data.uiKpis || {};
    const channelBarData = data.channelDistribution || [];
    const csatScore = uiKpis.csatScore || 0;
    const avgFeedback = uiKpis.avgFeedback || 0;
    const goalTickets = uiKpis.goalTickets || { total: 500, current: 0, percentageCompleted: 0 };
    const answeredCalls = uiKpis.answeredCalls || 0;
    const totalCalls = uiKpis.totalCalls || 0;
    const missedCalls = uiKpis.missedCalls || 0;
    const answerRate = totalCalls > 0 ? Math.round((answeredCalls / totalCalls) * 100) : 0;
    const rechartsData = (data.trendData || []).map((d) => ({
        name: d._id ? d._id.split('-').slice(1).join('/') : '',
        assigned: d.assigned || 0,
        resolved: d.count || d.resolved || 0,
    }));

    return (
        <div className="cd-bento-layout">
            <div className="cd-bento-header">
                <div>
                    <h1>Welcome back, {tlUser.name.split(" ")[0]}!</h1>
                    <p>Here is what's happening with your team's tasks today.</p>
                </div>
                <div className="cd-bento-date">{new Date().toLocaleDateString("en-US", { weekday: 'long', month: 'long', day: 'numeric' })}</div>
            </div>
            <div className="cd-bento-kpis">
                <StatCardDark title="Active Agents" value={loading ? "..." : data.totalAgents || 0} note="Online agents in your team" badge="Online" />
                <StatCardLight title="Open Tickets" value={loading ? "..." : data.activeTickets || 0} note="Currently in progress or open" badge={data.activeTickets || 0} />
                <StatCardLight title="Avg. Response Time" value={loading ? "..." : (kpis.avgFirstResponseTime > 0 ? `${Math.floor(kpis.avgFirstResponseTime / 60)}m ${kpis.avgFirstResponseTime % 60}s` : '0s')} note="First response time" badge={kpis.avgFirstResponseTime ?? ""} />
                <StatCardLight title="Avg. Call Duration" value={loading ? "..." : (uiKpis.avgCallDurationString || '0s')} note="Average voice session" badge={totalCalls > 0 ? `${totalCalls} calls` : ""} />
            </div>
            <div className="cd-bento-main">
                <div className="cd-bento-left">
                    <div className="cd-chart-big-card">
                        <div className="cd-chart-big-header">
                            <div><p className="cd-chart-big-title">Performance Trend</p><p className="cd-chart-big-sub">Tickets vs Calls processed</p></div>
                            <PeriodDropdown value={period} onChange={setPeriod} />
                        </div>
                        <div className="cd-chart-area" style={{ height: '220px', padding: '10px 0 0 0' }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={rechartsData} margin={{ top: 5, right: 20, left: -20, bottom: 5 }}>
                                    <defs>
                                        <linearGradient id="tl-colorAssigned" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#0d2137" stopOpacity={0.3} /><stop offset="95%" stopColor="#0d2137" stopOpacity={0} />
                                        </linearGradient>
                                        <linearGradient id="tl-colorResolved" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#CAF301" stopOpacity={0.4} /><stop offset="95%" stopColor="#CAF301" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f2f5" />
                                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#9ca3af' }} minTickGap={20} />
                                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#9ca3af' }} />
                                    <RechartsTooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }} />
                                    <Area type="natural" dataKey="assigned" name="Assigned" stroke="#0d2137" fillOpacity={1} fill="url(#tl-colorAssigned)" strokeWidth={3} activeDot={{ r: 6, fill: '#0d2137', stroke: '#fff', strokeWidth: 2 }} />
                                    <Area type="natural" dataKey="resolved" name="Resolved" stroke="#CAF301" fillOpacity={1} fill="url(#tl-colorResolved)" strokeWidth={3} activeDot={{ r: 6, fill: '#CAF301', stroke: '#0d2137', strokeWidth: 2 }} />
                                    <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: '12px', color: '#6b7280' }} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>
                <div className="cd-bento-right">
                    <div className="cd-timetracker-card cd-timetracker-sleek">
                        <div className="cd-tt-info">
                            <p className="cd-timetracker-title">Avg. Response Time</p>
                            <p className="cd-timetracker-time">{loading ? '...' : (kpis.avgFirstResponseTime > 0 ? `${Math.floor(kpis.avgFirstResponseTime / 60)}m ${kpis.avgFirstResponseTime % 60}s` : '0s')}</p>
                        </div>
                    </div>
                    <div className="cd-stat-card cd-tasks-overview-card" style={{ flex: 1 }}>
                        <div className="cd-stat-card-header">
                            <p className="cd-stat-title">Today's Reminder</p>
                            <div className="cd-stat-header-right"><span className="cd-stat-ext-link"><ArrowUpRightIcon className="cd-ext-icon" /></span></div>
                        </div>
                        <div className="cd-tasks-list-mini"><p className="cd-tasks-empty-text">No tasks for today</p></div>
                    </div>
                </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr 1fr', gap: '16px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                    <div className="cd-chart-card">
                        <p className="cd-chart-title">Channels Breakdown</p>
                        {channelBarData.length > 0 ? channelBarData.map((ch) => (
                            <div key={ch.name} className="cd-bar-row">
                                <span className="cd-bar-label">{ch.name}</span>
                                <div className="cd-bar-track"><div className="cd-bar-fill" style={{ width: ch.percent + "%" }} /></div>
                                <span className="cd-bar-pct">{ch.percent}%</span>
                            </div>
                        )) : <p style={{ fontSize: '12px', color: '#94a3b8', marginTop: '12px' }}>No channel data</p>}
                    </div>
                    <div className="cd-goal-tickets-card">
                        <div className="cd-goal-tickets-header">
                            <p className="cd-goal-tickets-title">Goal Tickets {goalTickets.total || 500}</p>
                            <button className="cd-goal-link"><ArrowUpRightIcon className="cd-icon-link" /></button>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'center', margin: '16px 0 12px 0' }}>
                            <div className="cd-goal-ring-wrap" style={{ position: 'relative', width: '72px', height: '72px' }}>
                                <svg viewBox="0 0 80 80" style={{ width: '72px', height: '72px', display: 'block' }}>
                                    <defs>
                                        <linearGradient id="tl-goal-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                                            <stop offset="0%" stopColor="#3e622b" /><stop offset="100%" stopColor="#8ac33f" />
                                        </linearGradient>
                                    </defs>
                                    <circle cx="40" cy="40" r="34" fill="none" stroke="#e8f5e9" strokeWidth="7" />
                                    <circle cx="40" cy="40" r="34" fill="none" stroke="url(#tl-goal-ring-grad)" strokeWidth="7" strokeLinecap="round"
                                        strokeDasharray={`${Math.round(213.6 * ((goalTickets.percentageCompleted ?? 0) / 100))} 213.6`}
                                        style={{ transform: 'rotate(-90deg)', transformOrigin: '40px 40px', transition: 'stroke-dasharray 1s cubic-bezier(0.34,1.56,0.64,1)' }} />
                                </svg>
                                <div className="cd-goal-ring-center">
                                    <span style={{ fontSize: '20px', fontWeight: '700', color: '#1a2332', lineHeight: 1 }}>{loading ? "…" : (goalTickets.current ?? 0)}</span>
                                </div>
                            </div>
                        </div>
                        <div className="cd-goal-tickets-footer">
                            <p className="cd-goal-note"><span className="cd-note-badge">{data.resolvedToday || 0}</span> Resolved</p>
                            <span className="cd-goal-tickets-pct">{goalTickets.percentageCompleted ?? 0}% completed</span>
                        </div>
                    </div>
                </div>
                <div className="cd-stat-card cd-call-stats-card" style={{ display: 'flex', flexDirection: 'column' }}>
                    <div className="cd-stat-card-header"><p className="cd-stat-title">Call Performance</p></div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                        <div className="cd-call-box cd-call-box-green" style={{ flex: 1 }}><span className="cd-call-box-label">Answered</span><strong className="cd-call-box-value">{loading ? '...' : answeredCalls}</strong></div>
                        <div className="cd-call-box cd-call-box-blue" style={{ flex: 1 }}><span className="cd-call-box-label">Total Calls</span><strong className="cd-call-box-value">{loading ? '...' : totalCalls}</strong></div>
                        <div className="cd-call-box cd-call-box-red" style={{ flex: 1 }}><span className="cd-call-box-label">Missed</span><strong className="cd-call-box-value">{loading ? '...' : missedCalls}</strong></div>
                        <div className="cd-call-box cd-call-box-gold" style={{ flex: 1 }}><span className="cd-call-box-label">Avg. Duration</span><strong className="cd-call-box-value">{loading ? '...' : (uiKpis.avgCallDurationString || '0s')}</strong></div>
                    </div>
                    <div className="cd-call-answer-rate">
                        <div className="cd-call-answer-rate-row">
                            <span className="cd-call-answer-rate-label">Answer Rate</span>
                            <strong className="cd-call-answer-rate-pct">{answerRate}%</strong>
                        </div>
                        <div className="cd-call-answer-bar-track"><div className="cd-call-answer-bar-fill" style={{ width: `${answerRate}%` }} /></div>
                    </div>
                </div>
                <div className="cd-bento-stack">
                    <div className="cd-feedback-card">
                        <div className="cd-feedback-header"><p className="cd-feedback-title">Avg. Feedback</p></div>
                        <p className="cd-feedback-rating-text">
                            {loading ? '...' : (avgFeedback || <span className="cd-empty-dash">—</span>)}
                            {!loading && avgFeedback > 0 && <span className="cd-feedback-max"> / 5</span>}
                        </p>
                        <div className="cd-stars">
                            <svg width="0" height="0" style={{ position: "absolute" }}>
                                <defs><linearGradient id="tl-star-grad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="#3e622b" /><stop offset="100%" stopColor="#8ac33f" /></linearGradient></defs>
                            </svg>
                            {[1, 2, 3, 4, 5].map((s) => {
                                if (s <= Math.floor(avgFeedback)) return <StarSolid key={s} className="cd-star" style={{ fill: "url(#tl-star-grad)" }} />;
                                if (s === Math.ceil(avgFeedback) && avgFeedback % 1 !== 0) return (
                                    <div key={s} className="cd-star-half-wrap">
                                        <StarIcon className="cd-star cd-star-empty" style={{ position: "absolute", zIndex: 2 }} />
                                        <div style={{ width: `${(avgFeedback % 1) * 100}%`, overflow: "hidden", position: "absolute", left: 0, top: 0, bottom: 0, zIndex: 1 }}>
                                            <StarSolid className="cd-star" style={{ fill: "url(#tl-star-grad)", position: "absolute", left: 0 }} />
                                        </div>
                                    </div>
                                );
                                return <StarIcon key={s} className="cd-star cd-star-empty" />;
                            })}
                        </div>
                    </div>
                    <div className="cd-cast-card">
                        <div className="cd-cast-header"><p className="cd-cast-title">CSAT Status</p></div>
                        <div className="cd-cast-body">
                            <div className="cd-cast-chart-wrap">
                                <svg viewBox="0 0 120 120" className="cd-cast-svg">
                                    <circle cx="60" cy="60" r="46" fill="none" stroke="#e6e9ed" strokeWidth="15" />
                                    <circle cx="60" cy="60" r="46" fill="none" stroke="#137c9f" strokeWidth="15" strokeLinecap="round" strokeDasharray={`${Math.round(289 * (csatScore / 100))} 289`} />
                                    <circle cx="60" cy="60" r="46" fill="none" stroke="#042835" strokeWidth="15" strokeLinecap="round" strokeDasharray={`${Math.round(289 * (csatScore / 100) * 0.6)} 289`} />
                                </svg>
                                <div className="cd-cast-chart-info">
                                    <p className="cd-cast-chart-val">{loading ? '...' : csatScore}%</p>
                                    <p className="cd-cast-chart-sub">Score</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function NotificationModal({ agent, onClose, onSent }) {
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [type, setType] = useState('info');
    const [loading, setLoading] = useState(false);
    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!title.trim() || !message.trim()) return;
        setLoading(true);
        try {
            await teamLeaderApi.notifyAgent(agent._id, { title, message, type });
            alert("Notification sent to " + agent.name);
            onSent();
        } catch (e) { alert("Failed to send notification: " + e.message); }
        finally { setLoading(false); }
    };
    return (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(4,40,53,0.4)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '20px' }}>
            <div style={{ background: '#fff', borderRadius: '16px', width: '100%', maxWidth: '480px', padding: '32px', boxShadow: '0 20px 50px rgba(0,0,0,0.1)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
                    <h2 style={{ fontSize: '20px', fontWeight: '700', color: '#042835', margin: 0 }}>Notify {agent.name}</h2>
                    <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#97a3b6' }}>×</button>
                </div>
                <form onSubmit={handleSubmit}>
                    <div style={{ marginBottom: '20px' }}>
                        <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#667085', marginBottom: '8px' }}>Title</label>
                        <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Performance Update"
                            style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '14px', outline: 'none' }} />
                    </div>
                    <div style={{ marginBottom: '20px' }}>
                        <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#667085', marginBottom: '8px' }}>Message</label>
                        <textarea required rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Type your message here..."
                            style={{ width: '100%', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '14px', outline: 'none', resize: 'none' }} />
                    </div>
                    <div style={{ marginBottom: '24px' }}>
                        <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#667085', marginBottom: '8px' }}>Level</label>
                        <div style={{ display: 'flex', gap: '10px' }}>
                            {['info', 'success', 'warning', 'error'].map(t => (
                                <button key={t} type="button" onClick={() => setType(t)}
                                    style={{ padding: '8px 12px', borderRadius: '8px', border: type === t ? '2px solid #042835' : '1px solid #e2e8f0', background: type === t ? '#f1f5f9' : '#fff', fontSize: '12px', fontWeight: '600', textTransform: 'capitalize', cursor: 'pointer' }}>
                                    {t}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: '12px' }}>
                        <button type="button" onClick={onClose} style={{ flex: 1, padding: '14px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#fff', fontWeight: '600', cursor: 'pointer' }}>Cancel</button>
                        <button type="submit" disabled={loading} style={{ flex: 1, padding: '14px', borderRadius: '12px', border: 'none', background: '#042835', color: '#CAF301', fontWeight: '600', cursor: 'pointer', opacity: loading ? 0.7 : 1 }}>
                            {loading ? 'Sending...' : 'Send Notification'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

function TeamView({ agents, loading, onSelectAgent }) {
    const [notifyingAgent, setNotifyingAgent] = useState(null);
    if (loading) return <div className="cd-bento-layout" style={{ justifyContent: 'center', alignItems: 'center' }}><div className="cd-spinner" /></div>;
    if (!agents.length) return (
        <div className="cd-bento-layout">
            <div className="cd-bento-header"><div><h1>Team Members</h1><p>No agents are assigned to your team yet.</p></div></div>
            <div style={{ background: '#fff', borderRadius: 16, padding: 32, border: '1px solid #e6e9ed', color: '#667085', fontSize: 14, lineHeight: 1.6 }}>Ask your company manager to assign agents to you.</div>
        </div>
    );
    return (
        <div className="cd-bento-layout">
            <div className="cd-bento-header"><div><h1>Team Members</h1><p>Monitor your agents' active workloads.</p></div></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '24px' }}>
                {agents.map(agent => (
                    <div key={agent._id} style={{ background: '#fff', borderRadius: '16px', border: '1px solid #e6e9ed', padding: '24px', transition: 'box-shadow 0.2s', position: 'relative' }}
                        onMouseEnter={(e) => e.currentTarget.style.boxShadow = '0 12px 24px rgba(4,40,53,0.05)'}
                        onMouseLeave={(e) => e.currentTarget.style.boxShadow = 'none'}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '24px', cursor: 'pointer' }} onClick={() => onSelectAgent(agent)}>
                            <div className="cd-tkt-avatar cd-tkt-avatar-active" style={{ width: '48px', height: '48px', fontSize: '18px', background: '#042835', color: '#fff' }}>{agent.name.substring(0, 2).toUpperCase()}</div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <p style={{ fontSize: '16px', fontWeight: '600', color: '#042835', margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{agent.name}</p>
                                <p style={{ fontSize: '13px', color: '#97a3b6', margin: '4px 0 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{agent.email}</p>
                            </div>
                            <span style={{ display: 'inline-block', width: '10px', height: '10px', borderRadius: '50%', backgroundColor: agent.isOnline ? '#25D366' : '#FF4B4B' }} />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderTop: '1px solid #f0f2f5', paddingTop: '16px' }}>
                            <div onClick={() => onSelectAgent(agent)} style={{ cursor: 'pointer' }}>
                                <p style={{ fontSize: '12px', color: '#97a3b6', margin: '0 0 4px 0' }}>Active Tickets</p>
                                <p style={{ fontSize: '20px', fontWeight: 'bold', color: '#042835', margin: 0 }}>{agent.activeTickets}</p>
                            </div>
                            <div style={{ display: 'flex', gap: '12px' }}>
                                <button onClick={() => setNotifyingAgent(agent)} style={{ background: '#f1f5f9', padding: '6px 12px', border: 'none', borderRadius: '8px', color: '#042835', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}>Notify</button>
                                <button onClick={() => onSelectAgent(agent)} style={{ background: 'transparent', padding: '0', border: 'none', color: '#137c9f', fontSize: '13px', fontWeight: '600', cursor: 'pointer', whiteSpace: 'nowrap' }}>Details</button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
            {notifyingAgent && <NotificationModal agent={notifyingAgent} onClose={() => setNotifyingAgent(null)} onSent={() => setNotifyingAgent(null)} />}
        </div>
    );
}

function QueueManagementView({ agents }) {
    const [tickets, setTickets] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedTickets, setSelectedTickets] = useState([]);
    const [assigningTo, setAssigningTo] = useState("");
    const [isAssigning, setIsAssigning] = useState(false);
    const fetchUnassigned = useCallback(async () => {
        setLoading(true);
        try { const data = await teamLeaderApi.getUnassignedQueue(); setTickets(data.tickets || []); }
        catch (e) { console.error("Error fetching queue", e); }
        finally { setLoading(false); }
    }, []);
    useEffect(() => { fetchUnassigned(); }, [fetchUnassigned]);
    const handleAssign = async () => {
        if (!assigningTo || selectedTickets.length === 0) return;
        setIsAssigning(true);
        try { await teamLeaderApi.bulkAssignTickets(selectedTickets, assigningTo); alert("Tickets assigned successfully!"); setSelectedTickets([]); setAssigningTo(""); fetchUnassigned(); }
        catch (e) { alert("Failed to assign tickets"); }
        finally { setIsAssigning(false); }
    };
    const toggleTicket = (id) => setSelectedTickets(prev => prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id]);
    return (
        <div className="cd-bento-layout">
            <div className="cd-bento-header" style={{ margin: '0 0 24px 0' }}>
                <div><h1>Queue Management</h1><p>Assign pending tickets to available agents.</p></div>
                {selectedTickets.length > 0 && (
                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                        <span style={{ fontSize: '14px', fontWeight: '500' }}>{selectedTickets.length} Selected</span>
                        <select style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #d1d5db' }} value={assigningTo} onChange={(e) => setAssigningTo(e.target.value)}>
                            <option value="">Select Agent...</option>
                            {agents.map(a => <option key={a._id} value={a._id}>{a.name} ({a.activeTickets} active)</option>)}
                        </select>
                        <button style={{ padding: '8px 16px', background: '#042835', color: '#fff', borderRadius: '8px', border: 'none', cursor: 'pointer', opacity: (!assigningTo || isAssigning) ? 0.7 : 1 }} disabled={!assigningTo || isAssigning} onClick={handleAssign}>Assign</button>
                    </div>
                )}
            </div>
            {loading ? <div className="cd-spinner" /> : (
                <div style={{ background: '#fff', borderRadius: '16px', border: '1px solid #e6e9ed', overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                        <thead style={{ background: '#f9fafb', borderBottom: '1px solid #e6e9ed', fontSize: '13px', color: '#6b7280' }}>
                            <tr>
                                <th style={{ padding: '16px' }} width="50"><input type="checkbox" onChange={(e) => setSelectedTickets(e.target.checked ? tickets.map(t => t._id) : [])} checked={selectedTickets.length === tickets.length && tickets.length > 0} /></th>
                                <th style={{ padding: '16px' }}>Ticket #</th>
                                <th style={{ padding: '16px' }}>Customer</th>
                                <th style={{ padding: '16px' }}>Channel</th>
                                <th style={{ padding: '16px' }}>Priority</th>
                            </tr>
                        </thead>
                        <tbody>
                            {tickets.length === 0 ? <tr><td colSpan="5" style={{ padding: '32px', textAlign: 'center', color: '#9ca3af' }}>No unassigned tickets found.</td></tr>
                                : tickets.map(t => (
                                    <tr key={t._id} style={{ borderBottom: '1px solid #e6e9ed', fontSize: '14px' }}>
                                        <td style={{ padding: '16px' }}><input type="checkbox" checked={selectedTickets.includes(t._id)} onChange={() => toggleTicket(t._id)} /></td>
                                        <td style={{ padding: '16px', fontWeight: '500' }}>#{t.ticketNumber}</td>
                                        <td style={{ padding: '16px' }}>{t.userId?.name || 'Unknown'}</td>
                                        <td style={{ padding: '16px', textTransform: 'capitalize' }}>{t.channel}</td>
                                        <td style={{ padding: '16px' }}><span className={`cd-tkt-priority-dot ${t.priority === 'urgent' ? 'cd-priority-high' : 'cd-priority-normal'}`}></span> {t.priority}</td>
                                    </tr>
                                ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

const STATUS_COLORS = { open: '#f59e0b', in_progress: '#3b82f6', resolved: '#25D366', closed: '#97a3b6' };
const STATUS_LABELS = { open: 'Open', in_progress: 'In Progress', resolved: 'Resolved', closed: 'Closed' };
const CHANNEL_ICONS = { telegram: '📤', whatsapp: '💬', instagram: '📷', facebook: '👍', web: '🌐' };
const ANALYSIS_STATUS_STYLE = {
    pending: { bg: '#fef3c7', color: '#92400e', label: 'Analysis pending' },
    completed: { bg: '#dcfce7', color: '#166534', label: 'AI analyzed' },
    failed: { bg: '#fee2e2', color: '#991b1b', label: 'Analysis failed' },
    not_applicable: { bg: '#f3f4f6', color: '#6b7280', label: '—' },
};

function pickFullAnalysis(qaRecord) {
    if (!qaRecord) return null;
    return qaRecord.fullAnalysis || qaRecord.analysis || null;
}

function QAPanel({ fa, qaData, scores, overallNum, regenerating, loadingQA, noteDraft, setNoteDraft, savingNote, runRegenerateQA, submitTeamNote }) {
    const churnColor = (p) => p >= 0.6 ? '#ef4444' : p >= 0.3 ? '#f59e0b' : '#16a34a';
    const churnBg = (p) => p >= 0.6 ? 'rgba(239,68,68,0.08)' : p >= 0.3 ? 'rgba(245,158,11,0.08)' : 'rgba(22,163,74,0.08)';
    const resColors = {
        resolved: { bg: '#f0fdf4', border: '#86efac', badge: '#16a34a' },
        contained_only: { bg: '#fffbeb', border: '#fde68a', badge: '#d97706' },
        unresolved: { bg: '#fff1f2', border: '#fecdd3', badge: '#e11d48' },
        escalated: { bg: '#eff6ff', border: '#bfdbfe', badge: '#2563eb' },
    };

    return (
        <div style={{ flex: 1, overflowY: 'auto', background: '#f4f6f9', display: 'flex', flexDirection: 'column' }}>

            {/* ── Top Bar ── */}
            <div style={{
                padding: '14px 20px', borderBottom: '1px solid #e6e9ed',
                background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                boxShadow: '0 1px 4px rgba(4,40,53,0.04)'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{
                        width: 36, height: 36, borderRadius: 10,
                        background: 'linear-gradient(135deg,#042835,#0a4a6e)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                            <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" stroke="#CAF301" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    </div>
                    <div>
                        <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#042835', letterSpacing: '-0.2px' }}>QA Analysis</p>
                        <p style={{ margin: 0, fontSize: 11, color: '#94a3b8' }}>AI-powered conversation review</p>
                    </div>
                </div>
                <button type="button" onClick={runRegenerateQA} disabled={regenerating || loadingQA}
                    style={{
                        display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px',
                        borderRadius: 8, border: 'none', fontSize: 12, fontWeight: 600,
                        cursor: (regenerating || loadingQA) ? 'wait' : 'pointer',
                        background: (regenerating || loadingQA) ? '#f1f5f9' : '#042835',
                        color: (regenerating || loadingQA) ? '#94a3b8' : '#CAF301',
                        boxShadow: (regenerating || loadingQA) ? 'none' : '0 2px 8px rgba(4,40,53,0.2)',
                        transition: 'all 0.2s',
                    }}>
                    {regenerating ? (
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" style={{ animation: 'spin 1s linear infinite' }}>
                            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="31.4" strokeDashoffset="10" />
                        </svg>
                    ) : (
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                            <path d="M1 4v6h6M23 20v-6h-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    )}
                    {regenerating ? 'Analyzing...' : 'Run / refresh AI analysis'}
                </button>
            </div>

            {/* Loading */}
            {loadingQA ? (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12, color: '#94a3b8' }}>
                    <SparklesIcon style={{ width: 32, opacity: 0.25 }} />
                    <p style={{ margin: 0, fontSize: 13, fontWeight: 500 }}>Loading analysis...</p>
                </div>
            ) : qaData && fa ? (
                <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 12 }}>

                    {/* ── Hero Score Card ── */}
                    <div style={{
                        background: 'linear-gradient(135deg, #042835 0%, #073d55 100%)',
                        borderRadius: 16, padding: '20px 22px',
                        display: 'grid', gridTemplateColumns: '76px 1fr', gap: 18, alignItems: 'center',
                        boxShadow: '0 4px 20px rgba(4,40,53,0.15)',
                        position: 'relative', overflow: 'hidden',
                    }}>
                        {/* bg decoration */}
                        <div style={{ position: 'absolute', width: 160, height: 160, borderRadius: '50%', background: 'rgba(202,243,1,0.04)', top: -50, right: -20, pointerEvents: 'none' }} />
                        {/* Ring */}
                        <div style={{ position: 'relative', width: 76, height: 76 }}>
                            <svg width="76" height="76" viewBox="0 0 76 76">
                                <circle cx="38" cy="38" r="30" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="6" />
                                <circle cx="38" cy="38" r="30" fill="none"
                                    stroke={overallNum >= 70 ? '#CAF301' : overallNum >= 40 ? '#fbbf24' : '#f87171'}
                                    strokeWidth="6" strokeLinecap="round"
                                    strokeDasharray="188"
                                    strokeDashoffset={188 * (1 - (overallNum || 0) / 100)}
                                    transform="rotate(-90 38 38)"
                                    style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(0.34,1.56,0.64,1)' }}
                                />
                            </svg>
                            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
                                <span style={{ fontSize: 18, fontWeight: 800, color: '#fff', lineHeight: 1 }}>
                                    {overallNum != null ? Math.round(overallNum) : '—'}
                                </span>
                                <span style={{ fontSize: 8, color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase', letterSpacing: 0.5 }}>score</span>
                            </div>
                        </div>
                        {/* Info */}
                        <div>
                            <p style={{ margin: '0 0 3px', fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.5, color: 'rgba(202,243,1,0.55)' }}>CONVERSATION QUALITY</p>
                            <p style={{ margin: '0 0 5px', fontSize: 14, fontWeight: 700, color: '#fff' }}>
                                CSAT: <span style={{ color: '#CAF301' }}>{fa.customer_satisfaction || 'Unknown'}</span>
                            </p>
                            <p style={{ margin: 0, fontSize: 11, color: 'rgba(255,255,255,0.35)', lineHeight: 1.5 }}>
                                {fa.ticket_summary?.short_summary || fa.conversation_summary || ''}
                            </p>
                        </div>
                    </div>

                    {/* ── Score Pills ── */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                        {[
                            { label: 'Professionalism', val: scores.professionalism ?? fa.agent_analysis?.agent_professionalism_score ?? fa.communication_clarity_score, accent: '#0ea5e9' },
                            { label: 'Empathy', val: scores.empathy ?? fa.agent_analysis?.agent_empathy_score, accent: '#a855f7' },
                            { label: 'Quality', val: scores.quality ?? fa.quality_assessment?.conversation_quality_score, accent: '#CAF301' },
                        ].map(({ label, val, accent }) => (
                            <div key={label} style={{
                                background: '#fff', borderRadius: 12, padding: '14px 10px', textAlign: 'center',
                                border: '1px solid #eef0f3', boxShadow: '0 1px 4px rgba(4,40,53,0.04)'
                            }}>
                                <div style={{ fontSize: 26, fontWeight: 800, color: '#042835', lineHeight: 1, letterSpacing: -1 }}>{val ?? '—'}</div>
                                <div style={{ width: 20, height: 2.5, borderRadius: 100, background: accent, margin: '7px auto 6px' }} />
                                <div style={{ fontSize: 9, color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8 }}>{label}</div>
                            </div>
                        ))}
                    </div>

                    {/* ── Resolution ── */}
                    {(fa.resolution_analysis || fa.churn_prob != null) && (() => {
                        const st = fa.resolution_analysis?.resolution_status || 'unresolved';
                        const c = resColors[st] || { bg: '#f8fafc', border: '#e2e8f0', badge: '#64748b' };
                        return (
                            <div style={{ borderRadius: 14, padding: '14px 16px', background: c.bg, border: `1px solid ${c.border}` }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                                    <span style={{ fontSize: 12, fontWeight: 700, color: '#042835' }}>Resolution</span>
                                    <span style={{
                                        fontSize: 9, fontWeight: 700, padding: '2px 8px', borderRadius: 6,
                                        background: c.badge, color: '#fff', textTransform: 'uppercase', letterSpacing: 0.8
                                    }}>{st}</span>
                                    <span style={{
                                        marginLeft: 'auto', fontSize: 10, fontWeight: 600,
                                        color: fa.resolution_analysis?.ticket_closed_correctly ? '#16a34a' : '#ef4444'
                                    }}>
                                        {fa.resolution_analysis?.ticket_closed_correctly ? 'Closed correctly: Yes' : 'Closed correctly: No'}
                                    </span>
                                </div>
                                {fa.resolution_analysis?.resolution_reasoning && (
                                    <p style={{ margin: '0 0 10px', fontSize: 12, color: '#475569', lineHeight: 1.6 }}>
                                        {fa.resolution_analysis.resolution_reasoning}
                                    </p>
                                )}
                                {fa.churn_prob != null && (
                                    <div style={{
                                        display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px',
                                        background: churnBg(fa.churn_prob), borderRadius: 8,
                                        border: `1px solid ${churnColor(fa.churn_prob)}25`
                                    }}>
                                        <span style={{ fontSize: 10, color: '#64748b', fontWeight: 600, minWidth: 60 }}>Churn Risk</span>
                                        <strong style={{ fontSize: 13, fontWeight: 800, color: churnColor(fa.churn_prob) }}>{Math.round(fa.churn_prob * 100)}%</strong>
                                        <div style={{ flex: 1, height: 4, borderRadius: 100, background: '#e2e8f0', overflow: 'hidden' }}>
                                            <div style={{ height: '100%', width: `${fa.churn_prob * 100}%`, background: churnColor(fa.churn_prob), borderRadius: 100, transition: 'width 1s ease' }} />
                                        </div>
                                        {fa.dominant_customer_emotion && (
                                            <span style={{ fontSize: 10, color: '#64748b', whiteSpace: 'nowrap' }}>
                                                <strong>{fa.dominant_customer_emotion}</strong>
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })()}

                    {/* ── Agent Behavior ── */}
                    {(fa.agent_analysis || fa.agent_behavior) && (
                        <div style={{
                            background: '#fff', borderRadius: 14, padding: '14px 16px',
                            border: '1px solid #eef0f3', boxShadow: '0 1px 4px rgba(4,40,53,0.04)'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, paddingBottom: 10, borderBottom: '1px solid #f4f6f9' }}>
                                <div style={{
                                    width: 6, height: 20, borderRadius: 3,
                                    background: 'linear-gradient(180deg, #4f46e5, #818cf8)'
                                }} />
                                <p style={{ margin: 0, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#4f46e5' }}>Agent Behavior</p>
                            </div>
                            <p style={{ margin: '0 0 12px', fontSize: 12.5, color: '#475569', lineHeight: 1.65 }}>
                                {fa.agent_analysis?.tone_reasoning || fa.agent_analysis?.overall_tone || fa.agent_behavior || ''}
                            </p>
                            {(fa.agent_analysis?.strengths || []).slice(0, 3).map((x, i) => (
                                <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 7, alignItems: 'flex-start' }}>
                                    <div style={{
                                        width: 16, height: 16, borderRadius: 4, background: '#dcfce7',
                                        color: '#16a34a', fontSize: 9, fontWeight: 800,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        flexShrink: 0, marginTop: 2
                                    }}>✓</div>
                                    <p style={{ margin: 0, fontSize: 12, color: '#374151', lineHeight: 1.55 }}>{typeof x === 'string' ? x : x.message || JSON.stringify(x)}</p>
                                </div>
                            ))}
                            {(fa.quality_assessment?.main_failures || fa.agent_analysis?.issues || []).slice(0, 5).map((x, i) => (
                                <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 7, alignItems: 'flex-start' }}>
                                    <div style={{
                                        width: 16, height: 16, borderRadius: 4, background: '#fee2e2',
                                        color: '#dc2626', fontSize: 9, fontWeight: 800,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        flexShrink: 0, marginTop: 2
                                    }}>✕</div>
                                    <p style={{ margin: 0, fontSize: 12, color: '#374151', lineHeight: 1.55 }}>{typeof x === 'string' ? x : x.message || JSON.stringify(x)}</p>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* ── Recommendations ── */}
                    {(fa.recommendations?.for_agent || []).length > 0 && (
                        <div style={{
                            background: '#f0fdf4', borderRadius: 14, padding: '14px 16px',
                            border: '1px solid #bbf7d0'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                                <div style={{ width: 6, height: 20, borderRadius: 3, background: 'linear-gradient(180deg,#16a34a,#4ade80)' }} />
                                <p style={{ margin: 0, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#15803d' }}>Recommendations</p>
                            </div>
                            {fa.recommendations.for_agent.slice(0, 4).map((r, i) => (
                                <div key={i} style={{ display: 'flex', gap: 10, marginBottom: 8, alignItems: 'flex-start' }}>
                                    <div style={{
                                        width: 18, height: 18, borderRadius: 5, background: '#042835',
                                        color: '#CAF301', fontSize: 9, fontWeight: 800,
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        flexShrink: 0, marginTop: 1
                                    }}>{i + 1}</div>
                                    <p style={{ margin: 0, fontSize: 12, color: '#166534', lineHeight: 1.6 }}>{typeof r === 'string' ? r : r.message || JSON.stringify(r)}</p>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* ── Coaching Notes ── */}
                    <div style={{
                        background: '#fff', borderRadius: 14, padding: '14px 16px',
                        border: '1px solid #eef0f3', boxShadow: '0 1px 4px rgba(4,40,53,0.04)'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                            <div style={{ width: 6, height: 20, borderRadius: 3, background: 'linear-gradient(180deg,#64748b,#94a3b8)' }} />
                            <p style={{ margin: 0, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#64748b' }}>Coaching Notes</p>
                        </div>
                        {(qaData.teamLeaderNotes || []).length > 0 && (
                            <div style={{ marginBottom: 12, maxHeight: 140, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5 }}>
                                {(qaData.teamLeaderNotes || []).map((n, i) => (
                                    <div key={i} style={{
                                        fontSize: 12, color: '#475569', padding: '9px 11px',
                                        borderRadius: 8, background: '#f8fafc', border: '1px solid #f1f5f9'
                                    }}>
                                        {n.content}
                                        <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 4 }}>
                                            {n.createdAt ? new Date(n.createdAt).toLocaleString() : ''}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                        <textarea value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)}
                            placeholder="Add coaching or escalation notes..." rows={3}
                            style={{
                                width: '100%', boxSizing: 'border-box', padding: '10px 12px',
                                borderRadius: 8, border: '1px solid #e2e8f0', fontSize: 12,
                                marginBottom: 10, outline: 'none', resize: 'vertical',
                                fontFamily: 'inherit', color: '#374151', lineHeight: 1.6,
                                transition: 'border-color 0.2s',
                            }}
                            onFocus={(e) => e.target.style.borderColor = '#042835'}
                            onBlur={(e) => e.target.style.borderColor = '#e2e8f0'}
                        />
                        <button type="button" onClick={submitTeamNote} disabled={savingNote || !noteDraft.trim()}
                            style={{
                                padding: '8px 18px', borderRadius: 8, border: 'none', fontSize: 12, fontWeight: 600,
                                cursor: savingNote || !noteDraft.trim() ? 'not-allowed' : 'pointer',
                                background: savingNote || !noteDraft.trim() ? '#f1f5f9' : '#042835',
                                color: savingNote || !noteDraft.trim() ? '#94a3b8' : '#CAF301',
                                transition: 'all 0.2s',
                            }}>
                            {savingNote ? 'Saving...' : 'Save Note'}
                        </button>
                    </div>

                </div>
            ) : (
                /* ── Empty State ── */
                <div style={{
                    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexDirection: 'column', gap: 10, color: '#94a3b8', padding: 40
                }}>
                    <div style={{
                        width: 56, height: 56, borderRadius: 16, background: '#f1f5f9',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                        <SparklesIcon style={{ width: 24, opacity: 0.25 }} />
                    </div>
                    <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#475569' }}>No analysis yet</p>
                    <p style={{ margin: 0, fontSize: 12, textAlign: 'center', maxWidth: 200, lineHeight: 1.6, color: '#94a3b8' }}>
                        Click "Run / refresh AI analysis" above to generate an AI review.
                    </p>
                </div>
            )}
        </div>
    );
}
function TicketsView({ agents = [] }) {
    const [tickets, setTickets] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedTicket, setSelectedTicket] = useState(null);
    const [messages, setMessages] = useState([]);
    const [loadingMsgs, setLoadingMsgs] = useState(false);
    const [qaData, setQaData] = useState(null);
    const [loadingQA, setLoadingQA] = useState(false);
    const [regenerating, setRegenerating] = useState(false);
    const [noteDraft, setNoteDraft] = useState('');
    const [savingNote, setSavingNote] = useState(false);
    const [activePanel, setActivePanel] = useState('messages');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [agentFilter, setAgentFilter] = useState('');

    const fetchTicketList = useCallback(async () => {
        setLoading(true);
        try {
            const q = new URLSearchParams();
            if (statusFilter) q.set('status', statusFilter);
            if (agentFilter) q.set('agentId', agentFilter);
            const qs = q.toString();
            const data = await teamLeaderApi.getCompanyTickets(qs ? `?${qs}` : '');
            setTickets(data.tickets || []);
        } catch (e) { console.error(e); }
        setLoading(false);
    }, [statusFilter, agentFilter]);

    useEffect(() => { fetchTicketList(); }, [fetchTicketList]);

    const openTicket = async (ticket) => {
        setSelectedTicket(ticket); setMessages([]); setQaData(null); setNoteDraft(''); setActivePanel('messages'); setLoadingMsgs(true);
        try {
            const data = await teamLeaderApi.getTicketMessages(ticket._id);
            setMessages(data.messages || []);
            if (data.ticket) setSelectedTicket((prev) => ({ ...prev, ...data.ticket }));
        } catch (e) { console.error(e); }
        setLoadingMsgs(false);
    };

    const refreshQADetail = async (analysisId) => {
        const detail = await teamLeaderApi.getQADetail(analysisId);
        setQaData(detail);
    };

    const loadExistingQA = async () => {
        if (!selectedTicket) return;
        setLoadingQA(true);
        try {
            const existing = await teamLeaderApi.getQAResults(`?ticketId=${selectedTicket._id}&limit=1`);
            const items = existing?.results || [];
            if (items.length > 0) await refreshQADetail(items[0]._id);
            else setQaData(null);
        } catch (e) { console.error(e); setQaData(null); }
        setLoadingQA(false);
    };

    const openQAPanel = async () => {
        if (!selectedTicket) return;
        setActivePanel('qa');
        await loadExistingQA();
    };

    const runRegenerateQA = async () => {
        if (!selectedTicket) return;

        setRegenerating(true);

        const startTime = performance.now();

        try {
            console.log("Calling analysis endpoint...");

            const result = await teamLeaderApi.analyzeTicket(selectedTicket._id);

            const endTime = performance.now();

            const duration = ((endTime - startTime) / 1000).toFixed(2);

            console.log(`Analysis endpoint took ${duration} seconds`);

            if (result?.fullAnalysis) {
                setQaData({ fullAnalysis: result.fullAnalysis });
            } else if (result?.analysis) {
                setQaData({ fullAnalysis: result.analysis });
            } else if (result) {
                setQaData({ fullAnalysis: result });
            }

            fetchTicketList();

        } catch (e) {

            const endTime = performance.now();
            const duration = ((endTime - startTime) / 1000).toFixed(2);

            console.error(`Endpoint failed after ${duration} seconds`, e);

            alert(e.message || 'Analysis failed');
        }

        setRegenerating(false);
    };
    const submitTeamNote = async () => {
        if (!selectedTicket || !noteDraft.trim()) return;
        setSavingNote(true);
        try {
            await teamLeaderApi.patchTicketQANotes(selectedTicket._id, noteDraft.trim());
            setNoteDraft('');
            const existing = await teamLeaderApi.getQAResults(`?ticketId=${selectedTicket._id}&limit=1`);
            const items = existing?.results || [];
            if (items.length > 0) await refreshQADetail(items[0]._id);
        } catch (e) { alert(e.message || 'Could not save note'); }
        setSavingNote(false);
    };

    const filtered = tickets.filter((t) =>
        t.ticketNumber?.toLowerCase().includes(search.toLowerCase()) ||
        t.assignedTo?.name?.toLowerCase().includes(search.toLowerCase()) ||
        t.channel?.toLowerCase().includes(search.toLowerCase())
    );

    const fa = pickFullAnalysis(qaData);
    const scores = qaData?.scores || {};
    const overallNum = fa?.quality_assessment?.conversation_quality_score ?? scores.quality ?? null;

    return (
        <div className="cd-view-container" style={{ display: 'flex', height: '100%', gap: 0 }}>
            {/* Ticket list */}
            <div style={{ width: 340, minWidth: 300, borderRight: '1px solid #e6e9ed', display: 'flex', flexDirection: 'column', background: '#fff' }}>
                <div style={{ padding: '20px 16px 12px', borderBottom: '1px solid #e6e9ed' }}>
                    <h2 style={{ fontSize: 18, fontWeight: 700, color: '#042835', margin: '0 0 12px' }}>Tickets</h2>
                    <div style={{ position: 'relative', marginBottom: 10 }}>
                        <MagnifyingGlassIcon style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', width: 16, height: 16, color: '#97a3b6' }} />
                        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tickets..."
                            style={{ width: '100%', paddingLeft: 34, paddingRight: 12, paddingTop: 8, paddingBottom: 8, border: '1px solid #e6e9ed', borderRadius: 8, fontSize: 13, outline: 'none', boxSizing: 'border-box' }} />
                    </div>
                    <select value={agentFilter} onChange={(e) => setAgentFilter(e.target.value)}
                        style={{ width: '100%', marginBottom: 10, padding: '8px 10px', borderRadius: 8, border: '1px solid #e6e9ed', fontSize: 13, background: '#fff' }}>
                        <option value="">All agents</option>
                        {agents.map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}
                    </select>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {['', 'open', 'in_progress', 'resolved'].map((s) => (
                            <button key={s} onClick={() => setStatusFilter(s)}
                                style={{
                                    padding: '4px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600, border: 'none', cursor: 'pointer',
                                    background: statusFilter === s ? '#042835' : '#f0f2f5',
                                    color: statusFilter === s ? '#CAF301' : '#667085'
                                }}>
                                {s === '' ? 'All' : STATUS_LABELS[s]}
                            </button>
                        ))}
                    </div>
                </div>
                <div style={{ overflowY: 'auto', flex: 1 }}>
                    {loading ? <p style={{ padding: 20, color: '#97a3b6', fontSize: 13 }}>Loading...</p> :
                        filtered.length === 0 ? <p style={{ padding: 20, color: '#97a3b6', fontSize: 13 }}>No tickets found.</p> :
                            filtered.map((ticket) => {
                                const ast = ticket.context?.analysisStatus || 'not_applicable';
                                const astStyle = ANALYSIS_STATUS_STYLE[ast] || ANALYSIS_STATUS_STYLE.not_applicable;
                                return (
                                    <div key={ticket._id} onClick={() => openTicket(ticket)}
                                        style={{
                                            padding: '12px 16px', cursor: 'pointer', borderBottom: '1px solid #f0f2f5',
                                            background: String(selectedTicket?._id) === String(ticket._id) ? '#f5f9ff' : 'transparent',
                                            borderLeft: String(selectedTicket?._id) === String(ticket._id) ? '3px solid #137c9f' : '3px solid transparent'
                                        }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                            <span style={{ fontSize: 12, fontWeight: 700, color: '#042835' }}>#{ticket.ticketNumber}</span>
                                            <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 10, background: STATUS_COLORS[ticket.status] + '20', color: STATUS_COLORS[ticket.status] }}>{STATUS_LABELS[ticket.status] || ticket.status}</span>
                                        </div>
                                        <div style={{ fontSize: 11, marginBottom: 4 }}>
                                            <span style={{ fontWeight: 600, padding: '2px 6px', borderRadius: 6, background: astStyle.bg, color: astStyle.color }}>{astStyle.label}</span>
                                        </div>
                                        <div style={{ fontSize: 12, color: '#667085', marginBottom: 3 }}>
                                            {CHANNEL_ICONS[ticket.channel] || '🎫'} {ticket.channel}{ticket.assignedTo ? ` · ${ticket.assignedTo.name}` : ' · Unassigned'}
                                        </div>
                                        <div style={{ fontSize: 11, color: '#b0b8c4' }}>{new Date(ticket.createdAt).toLocaleDateString()}</div>
                                    </div>
                                );
                            })
                    }
                </div>
            </div>

            {/* Right panel */}
            {selectedTicket ? (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: '#f8fafc' }}>
                    <div style={{ padding: '16px 24px', background: '#fff', borderBottom: '1px solid #e6e9ed', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div>
                            <p style={{ fontSize: 12, color: '#97a3b6', margin: 0 }}>Ticket #{selectedTicket.ticketNumber}</p>
                            <p style={{ fontSize: 16, fontWeight: 700, color: '#042835', margin: '2px 0 0' }}>
                                {CHANNEL_ICONS[selectedTicket.channel]} {selectedTicket.channel?.toUpperCase()} — {selectedTicket.priority?.toUpperCase()} Priority
                            </p>
                        </div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <button type="button" onClick={() => setActivePanel('messages')}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                                    background: activePanel === 'messages' ? '#042835' : '#f0f2f5',
                                    color: activePanel === 'messages' ? '#CAF301' : '#667085', fontSize: 13, fontWeight: 600
                                }}>
                                <ChatBubbleLeftRightIcon style={{ width: 15, height: 15 }} /> Messages
                            </button>
                            <button type="button" onClick={openQAPanel}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
                                    background: activePanel === 'qa' ? '#042835' : '#f0f2f5',
                                    color: activePanel === 'qa' ? '#CAF301' : '#667085', fontSize: 13, fontWeight: 600
                                }}>
                                <SparklesIcon style={{ width: 15, height: 15 }} /> QA Analysis
                            </button>
                        </div>
                    </div>

                    {activePanel === 'messages' && (
                        <div style={{ flex: 1, overflowY: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {loadingMsgs ? <p style={{ color: '#97a3b6', fontSize: 13 }}>Loading messages...</p> :
                                messages.length === 0 ? <p style={{ color: '#97a3b6', fontSize: 13 }}>No messages found for this ticket.</p> :
                                    messages.map((msg, i) => {
                                        const isAgent = msg.role === 'agent';
                                        const isSystem = msg.role === 'system';
                                        return (
                                            <div key={i} style={{ display: 'flex', justifyContent: isAgent ? 'flex-end' : isSystem ? 'center' : 'flex-start' }}>
                                                {isSystem ? (
                                                    <span style={{ fontSize: 11, color: '#b0b8c4', background: '#f0f2f5', padding: '4px 10px', borderRadius: 20 }}>{msg.content}</span>
                                                ) : (
                                                    <div style={{
                                                        maxWidth: '70%', padding: '10px 14px', borderRadius: isAgent ? '16px 4px 16px 16px' : '4px 16px 16px 16px',
                                                        background: isAgent ? '#042835' : '#fff', color: isAgent ? '#fff' : '#042835',
                                                        boxShadow: '0 2px 8px rgba(0,0,0,0.06)', fontSize: 14, lineHeight: 1.5
                                                    }}>
                                                        <div style={{ fontSize: 10, fontWeight: 600, opacity: 0.6, marginBottom: 4, textTransform: 'uppercase' }}>{msg.role}</div>
                                                        {msg.content || (msg.mediaUrl && <a href={resolveMediaUrl(msg.mediaUrl)} target="_blank" rel="noreferrer" style={{ color: isAgent ? '#CAF301' : '#137c9f' }}>Attachment</a>)}
                                                        <div style={{ fontSize: 10, opacity: 0.5, marginTop: 4, textAlign: 'right' }}>{msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString() : ''}</div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })
                            }
                        </div>
                    )}

                    {activePanel === 'qa' && (
                        <QAPanel
                            fa={fa} qaData={qaData} scores={scores} overallNum={overallNum}
                            regenerating={regenerating} loadingQA={loadingQA}
                            noteDraft={noteDraft} setNoteDraft={setNoteDraft} savingNote={savingNote}
                            runRegenerateQA={runRegenerateQA} submitTeamNote={submitTeamNote}
                        />
                    )}
                </div>
            ) : (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', color: '#97a3b6' }}>
                    <TicketIcon style={{ width: 48, height: 48, marginBottom: 16, opacity: 0.3 }} />
                    <p style={{ fontSize: 15 }}>Select a ticket to view messages and analysis</p>
                </div>
            )}
        </div>
    );
}

const CALL_STATUS_LABEL = { ringing: 'Ringing', active: 'Active', ended: 'Ended', missed: 'Missed', rejected: 'Rejected' };

function CallsView({ agents = [] }) {
    const [calls, setCalls] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [agentFilter, setAgentFilter] = useState('');
    const [playingUrl, setPlayingUrl] = useState(null);

    useEffect(() => {
        const fetchCalls = async () => {
            setLoading(true);
            try { const data = await teamLeaderApi.getCompanyCalls('?limit=100'); setCalls(Array.isArray(data) ? data : (data?.calls || [])); }
            catch (e) { console.error(e); }
            setLoading(false);
        };
        fetchCalls();
    }, []);

    const formatDuration = (sec) => { if (!sec) return '—'; return `${Math.floor(sec / 60)}m ${sec % 60}s`; };
    const filtered = calls.filter((c) => {
        const agentName = (c.agentId?.name || '').toLowerCase();
        const channel = (c.channel || '').toLowerCase();
        const q = search.toLowerCase();
        return (!q || agentName.includes(q) || channel.includes(q)) && (!agentFilter || String(c.agentId?._id || c.agentId) === String(agentFilter));
    });

    return (
        <div className="cd-bento-layout">
            <div style={{ marginBottom: 20 }}>
                <h2 style={{ fontSize: 20, fontWeight: 700, color: '#042835', margin: '0 0 6px' }}>Call History</h2>
                <p style={{ fontSize: 13, color: '#97a3b6', margin: 0 }}>Team calls — listen to recordings and review details.</p>
            </div>
            <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 340 }}>
                    <MagnifyingGlassIcon style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', width: 16, color: '#97a3b6' }} />
                    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search agent or channel…"
                        style={{ width: '100%', paddingLeft: 34, paddingRight: 12, paddingTop: 9, paddingBottom: 9, border: '1px solid #e6e9ed', borderRadius: 10, fontSize: 13, outline: 'none', boxSizing: 'border-box' }} />
                </div>
                <select value={agentFilter} onChange={(e) => setAgentFilter(e.target.value)}
                    style={{ padding: '9px 12px', borderRadius: 10, border: '1px solid #e6e9ed', fontSize: 13, minWidth: 180, background: '#fff' }}>
                    <option value="">All agents</option>
                    {agents.map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}
                </select>
            </div>
            {playingUrl && (
                <div style={{ background: '#042835', borderRadius: 12, padding: '12px 20px', marginBottom: 20, display: 'flex', alignItems: 'center', gap: 16 }}>
                    <PhoneIcon style={{ width: 20, color: '#CAF301' }} />
                    <div style={{ flex: 1 }}><audio controls autoPlay src={playingUrl} style={{ width: '100%', height: 36 }} /></div>
                    <button type="button" onClick={() => setPlayingUrl(null)} style={{ background: 'none', border: 'none', color: '#CAF301', cursor: 'pointer', fontSize: 20 }}>✕</button>
                </div>
            )}
            {loading ? <p style={{ color: '#97a3b6' }}>Loading calls...</p> :
                filtered.length === 0 ? (
                    <div style={{ textAlign: 'center', paddingTop: 60, color: '#97a3b6' }}>
                        <PhoneIcon style={{ width: 48, margin: '0 auto 16px', opacity: 0.3 }} />
                        <p>No calls found.</p>
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {filtered.map((call) => {
                            const st = call.status || 'ended';
                            const endedOk = st === 'ended';
                            return (
                                <div key={call._id} style={{ background: '#fff', borderRadius: 14, padding: '16px 20px', border: '1px solid #e6e9ed', display: 'flex', alignItems: 'center', gap: 16 }}>
                                    <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#f0f2f5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <PhoneIcon style={{ width: 20, color: '#042835' }} />
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <p style={{ margin: 0, fontWeight: 600, fontSize: 14, color: '#042835' }}>{call.agentId?.name || 'Unknown Agent'}</p>
                                        <p style={{ margin: '3px 0 0', fontSize: 12, color: '#97a3b6' }}>{(call.channel || 'voice')} · {formatDuration(call.duration)} · {new Date(call.startedAt || call.createdAt).toLocaleString()}</p>
                                    </div>
                                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                        <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 20, background: endedOk ? '#dcfce7' : '#fef3c7', color: endedOk ? '#166534' : '#92400e' }}>{CALL_STATUS_LABEL[st] || st}</span>
                                        {call.recordingUrl && (
                                            <button type="button" onClick={() => setPlayingUrl(resolveMediaUrl(call.recordingUrl))}
                                                style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', background: '#042835', color: '#CAF301', fontSize: 12, fontWeight: 600 }}>
                                                <PlayCircleIcon style={{ width: 15 }} /> Listen
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )
            }
        </div>
    );
}

function AgentPerformanceView({ agent, onBack, period, setPeriod }) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [agentProfile, setAgentProfile] = useState(null);
    const [supervisorDraft, setSupervisorDraft] = useState('');
    const [savingSupervisor, setSavingSupervisor] = useState(false);

    useEffect(() => {
        const fetchPerf = async () => {
            setLoading(true);
            try {
                const perf = await teamLeaderApi.getAgentPerformance(agent._id, period);
                setData({ ...agent, ...perf });
                const prof = await teamLeaderApi.getAgentProfile(agent._id);
                setAgentProfile(prof.agent || prof);
            } catch (e) { console.error("Failed to load agent perf", e); }
            setLoading(false);
        };
        fetchPerf();
    }, [agent._id, period, agent]);

    const submitSupervisorNote = async () => {
        if (!supervisorDraft.trim()) return;
        setSavingSupervisor(true);
        try {
            await teamLeaderApi.patchAgentSupervisorNotes(agent._id, supervisorDraft.trim());
            setSupervisorDraft('');
            const prof = await teamLeaderApi.getAgentProfile(agent._id);
            setAgentProfile(prof.agent || prof);
        } catch (e) { alert(e.message || 'Could not save note'); }
        setSavingSupervisor(false);
    };

    const ui = data || agent;
    let trendPoints = "30,120 360,120", chartYLabels = [10, 5, 0], chartXLabels = ["-", "-", "-"], latestTrendVal = 0;
    if (data?.trendData?.length > 0) {
        const tData = data.trendData;
        const maxVal = Math.max(...tData.map(d => d.value), 4);
        chartYLabels = [Math.ceil(maxVal), Math.ceil(maxVal / 2), 0];
        chartXLabels = tData.map(d => d.label);
        trendPoints = tData.map((d, i) => `${30 + i * (330 / Math.max(1, tData.length - 1))},${120 - ((d.value / maxVal) * 90)}`).join(' ');
        latestTrendVal = tData[tData.length - 1].value;
    }
    const channelData = (data?.channelDistribution?.length > 0) ? data.channelDistribution : [{ name: 'No data', percent: 0 }];
    const estimatedCsat = data ? Math.min(100, Math.max(0, 100 - (data.avgResolutionTimeMs / 600000) * 5)) : 0;
    const avgScoreDisplay = (estimatedCsat / 20).toFixed(1);

    return (
        <div className="cd-view-container">
            <div className="cd-bento-layout">
                <div className="cd-bento-header">
                    <div>
                        <button onClick={onBack} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#137c9f', fontWeight: '500', marginBottom: '8px', fontSize: '14px', display: 'flex', alignItems: 'center' }}>
                            <span style={{ marginRight: '6px' }}>←</span> Back to Team
                        </button>
                        <h1>{agent.name}'s Analysis</h1>
                        <p>Detailed performance breakdown for {period}.</p>
                    </div>
                </div>
                <div className="cd-bento-kpis" style={{ opacity: loading ? 0.6 : 1, transition: 'opacity 0.2s' }}>
                    <StatCardDark title="Resolved Tickets" value={loading ? "..." : (ui.totalResolved || 0)} note={`Resolved within ${period.toLowerCase()} period`} />
                    <StatCardLight title="Avg Response Time" value={loading ? "..." : (ui.avgResponseTimeMs > 0 ? `${Math.round(ui.avgResponseTimeMs / 60000)}m` : '0m')} note="Time to first reply" badge="SLA: < 15m" />
                    <StatCardLight title="Avg Resolution Time" value={loading ? "..." : (ui.avgResolutionTimeMs > 0 ? `${Math.round(ui.avgResolutionTimeMs / 3600000)}h` : '0h')} note="Time to ticket closure" />
                    <StatCardLight title="Escalated Tickets" value={loading ? "..." : (ui.escalatedCount || 0)} note="High & Urgent Priority" badge={(ui.escalatedCount || 0) > 0 ? 'Warning' : 'Good'} />
                </div>
                <div className="cd-bento-main" style={{ opacity: loading ? 0.6 : 1, transition: 'opacity 0.2s' }}>
                    <div className="cd-bento-left">
                        <div className="cd-chart-big-card">
                            <div className="cd-chart-big-header">
                                <div><p className="cd-chart-big-title">Resolution Volume</p><p className="cd-chart-big-sub">Tickets processed over time</p></div>
                                <PeriodDropdown value={period} onChange={setPeriod} />
                            </div>
                            <div className="cd-chart-area">
                                <svg viewBox="0 0 390 140" className="cd-line-chart" preserveAspectRatio="none">
                                    {chartYLabels.map((v, i) => <text key={i} x="0" y={30 + i * 45} fontSize="9" fill="#aaa">{v}</text>)}
                                    <polyline points={trendPoints} fill="none" stroke="#CAF301" strokeWidth="2" strokeLinejoin="round" />
                                    {data?.trendData?.length > 0 && (() => {
                                        const maxV = Math.max(...data.trendData.map(d => d.value), 4);
                                        const cy = 120 - ((latestTrendVal / maxV) * 90);
                                        return (<>
                                            <circle cx="360" cy={cy} r="4" fill="#042835" />
                                            <rect x="338" y={cy - 17} width="44" height="16" rx="4" fill="#042835" />
                                            <text x="360" y={cy - 5} fontSize="9" fill="#fff" textAnchor="middle">{latestTrendVal}</text>
                                        </>);
                                    })()}
                                </svg>
                                <div className="cd-chart-xaxis">{chartXLabels.slice(0, 8).map((m, i) => <span key={i}>{m}</span>)}</div>
                            </div>
                        </div>
                        <div className="cd-bento-split">
                            <div className="cd-chart-card" style={{ flex: 1 }}>
                                <p className="cd-chart-title">Resolved by Channel</p>
                                {channelData.map((ch, idx) => (
                                    <div key={idx} className="cd-bar-row">
                                        <span className="cd-bar-label">{ch.name}</span>
                                        <div className="cd-bar-track"><div className="cd-bar-fill" style={{ width: Math.max(0, ch.percent) + "%" }} /></div>
                                        <span className="cd-bar-pct">{ch.percent}%</span>
                                    </div>
                                ))}
                            </div>
                            <div className="cd-chart-card" style={{ flex: 1 }}>
                                <p className="cd-chart-title">Priority Impact</p>
                                <div className="cd-bar-row" style={{ marginTop: 16 }}>
                                    <span className="cd-bar-label" style={{ minWidth: 80 }}>Escalated</span>
                                    <div className="cd-bar-track"><div className="cd-bar-fill" style={{ background: '#FF4B4B', width: Math.max(0, ((ui.escalatedCount || 0) / Math.max(1, ui.totalResolved || 1)) * 100) + "%" }} /></div>
                                    <span className="cd-bar-pct">{ui.escalatedCount || 0}</span>
                                </div>
                                <div className="cd-bar-row">
                                    <span className="cd-bar-label" style={{ minWidth: 80 }}>Standard</span>
                                    <div className="cd-bar-track"><div className="cd-bar-fill" style={{ background: '#25D366', width: Math.max(0, (((ui.totalResolved || 0) - (ui.escalatedCount || 0)) / Math.max(1, ui.totalResolved || 1)) * 100) + "%" }} /></div>
                                    <span className="cd-bar-pct">{(ui.totalResolved || 0) - (ui.escalatedCount || 0)}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="cd-bento-right">
                        <div className="cd-feedback-card" style={{ flex: 1 }}>
                            <div className="cd-feedback-header"><p className="cd-feedback-title">Est. Customer Satisfaction</p></div>
                            <p className="cd-feedback-rating-text">{(!data || isNaN(avgScoreDisplay)) ? "N/A" : avgScoreDisplay} <span className="cd-feedback-max">/ 5</span></p>
                            <div className="cd-stars">
                                <svg width="0" height="0" style={{ position: "absolute" }}>
                                    <defs><linearGradient id="star-grad-perf" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="#3e622b" /><stop offset="100%" stopColor="#8ac33f" /></linearGradient></defs>
                                </svg>
                                {[1, 2, 3, 4, 5].map((s) => {
                                    const score = Number(avgScoreDisplay) || 0;
                                    if (s <= Math.floor(score)) return <StarSolid key={s} className="cd-star" style={{ fill: "url(#star-grad-perf)" }} />;
                                    if (s === Math.ceil(score) && score % 1 !== 0) return (
                                        <div key={s} className="cd-star-half-wrap">
                                            <StarIcon className="cd-star cd-star-empty" style={{ position: "absolute", zIndex: 2 }} />
                                            <div style={{ width: `${(score % 1) * 100}%`, overflow: "hidden", position: "absolute", left: 0, top: 0, bottom: 0, zIndex: 1 }}>
                                                <StarSolid className="cd-star" style={{ fill: "url(#star-grad-perf)", position: "absolute", left: 0 }} />
                                            </div>
                                        </div>
                                    );
                                    return <StarIcon key={s} className="cd-star cd-star-empty" />;
                                })}
                            </div>
                        </div>
                        <div className="cd-cast-card" style={{ flex: 1 }}>
                            <div className="cd-cast-header"><p className="cd-cast-title">Overall Score</p></div>
                            <div className="cd-cast-body">
                                <div className="cd-cast-chart-wrap" style={{ marginTop: 10 }}>
                                    <svg viewBox="0 0 120 120" className="cd-cast-svg" style={{ width: 80, height: 80 }}>
                                        <circle cx="60" cy="60" r="46" fill="none" stroke="#e6e9ed" strokeWidth="15" />
                                        <circle cx="60" cy="60" r="46" fill="none" stroke="#137c9f" strokeWidth="15" strokeLinecap="round" strokeDasharray={`${Math.round(289 * ((estimatedCsat || 0) / 100))} 289`} />
                                    </svg>
                                    <div className="cd-cast-chart-info" style={{ marginLeft: 16 }}>
                                        <p className="cd-cast-chart-val" style={{ fontSize: 24 }}>{Math.round(estimatedCsat || 0)}%</p>
                                        <p className="cd-cast-chart-sub">CSAT</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="cd-chart-card" style={{ flex: '1 1 100%', minWidth: '100%', marginTop: 8 }}>
                            <p className="cd-chart-title">Supervisor coaching notes</p>
                            <p style={{ fontSize: 12, color: '#97a3b6', margin: '4px 0 12px' }}>Visible to managers and team leads; persisted on the agent profile.</p>
                            {(agentProfile?.supervisorNotes || []).length > 0 ? (
                                <div style={{ maxHeight: 200, overflowY: 'auto', marginBottom: 12 }}>
                                    {(agentProfile.supervisorNotes || []).map((n, idx) => (
                                        <div key={idx} style={{ fontSize: 13, color: '#042835', padding: '10px 0', borderBottom: '1px solid #f0f2f5' }}>
                                            {n.content}
                                            <div style={{ fontSize: 11, color: '#97a3b6', marginTop: 6 }}>{n.createdAt ? new Date(n.createdAt).toLocaleString() : ''}</div>
                                        </div>
                                    ))}
                                </div>
                            ) : <p style={{ fontSize: 13, color: '#97a3b6', marginBottom: 12 }}>No notes yet.</p>}
                            <textarea value={supervisorDraft} onChange={(e) => setSupervisorDraft(e.target.value)} placeholder="Add feedback for this employee…" rows={3}
                                style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 8, border: '1px solid #e6e9ed', fontSize: 13, marginBottom: 8 }} />
                            <button type="button" onClick={submitSupervisorNote} disabled={savingSupervisor || !supervisorDraft.trim()}
                                style={{ padding: '8px 16px', borderRadius: 8, border: 'none', cursor: savingSupervisor ? 'wait' : 'pointer', background: '#042835', color: '#CAF301', fontSize: 13, fontWeight: 600, opacity: savingSupervisor ? 0.75 : 1 }}>
                                {savingSupervisor ? 'Saving…' : 'Save note'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}


/* ═══════════════════════════════════════
   ANALYTICS VIEW
═══════════════════════════════════════ */
function AnalyticsView() {
    const [filter, setFilter] = useState("All Tickets");
    const [filterOpen, setFilterOpen] = useState(false);
    const [analyticsData, setAnalyticsData] = useState([]);
    const [analyzingId, setAnalyzingId] = useState(null);
    const [analysisModal, setAnalysisModal] = useState(null); // { ticketId, result }

    const fetchAnalytics = useCallback(async () => {
        try {
            let queryParams = "";
            if (filter === "Resolved") queryParams = "?status=resolved";
            else if (filter === "Pending") queryParams = "?status=unresolved";
            else if (filter === "High Emotion") queryParams = "?sentiment=positive";
            else if (filter === "Low Emotion") queryParams = "?sentiment=negative";

            const data = await agentApi.getQAAutomatedResults(queryParams);
            const formatted = (data.results || []).map(r => ({
                id: r._id,
                ticketId: r.ticketId || r._id,
                ticketNumber: r.ticketNumber,
                name: r.customerId?.name || "Customer",
                address: "-",
                phone: "-",
                email: r.customerId?.email || "-",
                emotion: r.customerSentiment || "Neutral",
                behavior: `Professionalism: ${r.scores?.professionalism || 0}/10`,
                status: r.resolutionStatus || "Unknown",
                clarity: r.scores?.quality || 0,
                churn: "N/A",
                summary: `Ticket #${r.ticketNumber} - ${r.category || 'General'} on ${r.channel || 'chat'}`
            }));
            setAnalyticsData(formatted);
        } catch (error) {
            console.error("Fetch analytics failed:", error);
        }
    }, [filter]);

    useEffect(() => {
        fetchAnalytics();
    }, [filter, fetchAnalytics]);

    const handleAnalyze = useCallback(async (ticketId) => {
        setAnalyzingId(ticketId);
        try {
            const result = await agentApi.analyzeTicket(ticketId);
            const analysis = result.analysis || result;

            setAnalyticsData(prev => prev.map(row =>
                row.ticketId === ticketId ? {
                    ...row,
                    emotion: analysis.dominant_customer_emotion || row.emotion,
                    clarity: analysis.communication_clarity_score ?? row.clarity,
                    churn: analysis.churn_prob != null
                        ? `${Math.round(analysis.churn_prob * 100)}%`
                        : row.churn,
                    status: analysis.customer_satisfaction || row.status,
                } : row
            ));

            setAnalysisModal({ ticketId, result: analysis });
        } catch (error) {
            console.error("Analysis failed:", error);
            alert("Analysis failed: " + (error.message || "Unknown error"));
        } finally {
            setAnalyzingId(null);
        }
    }, []);

    const filterOptions = ["All Tickets", "Resolved", "Pending", "High Emotion", "Low Emotion"];

    const emotionTrendLabel = (trend) => {
        if (!trend) return "-";
        return `${trend.start || "?"} → ${trend.end || "?"}`;
    };

    const churnColor = (prob) => {
        if (prob == null) return "#6b7280";
        if (prob >= 0.7) return "#ef4444";
        if (prob >= 0.4) return "#f59e0b";
        return "#22c55e";
    };

    return (
        <div className="cd-analytics-layout">
            <div className="cd-page-heading cd-analytics-heading">
                <h1>Analytics</h1>
                <p>Plan, prioritize, and accomplish your tasks with Natiq.</p>
            </div>

            <div className="cd-table-card">
                <div className="cd-table-header-block">
                    <div style={{ position: "relative" }}>
                        <button
                            className="cd-table-filter-btn"
                            onClick={() => setFilterOpen(!filterOpen)}
                        >
                            {filter} <ChevronDownIcon className="cd-chevron-sm" style={{ marginLeft: 4 }} />
                        </button>
                        {filterOpen && (
                            <div className="cd-period-dropdown" style={{ top: "100%", right: 0, marginTop: 4, width: "160px" }}>
                                {filterOptions.map((f) => (
                                    <div
                                        key={f}
                                        className={`cd-period-option ${filter === f ? 'cd-period-active' : ''}`}
                                        onClick={() => { setFilter(f); setFilterOpen(false); }}
                                    >
                                        {f}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
                <div className="cd-table-responsive">
                    <table className="cd-analytics-table">
                        <thead>
                            <tr>
                                <th>Tickets</th>
                                <th>Customer Emotion</th>
                                <th>Agent Behavior</th>
                                <th>Resolution Status</th>
                                <th>Communication clarity</th>
                                <th>Churn Prob</th>
                                <th>Summary For Dashboard</th>
                                <th>AI Analysis</th>
                            </tr>
                        </thead>
                        <tbody>
                            {analyticsData.map((row) => (
                                <tr key={row.id}>
                                    <td className="cd-td-user">
                                        <p className="cd-td-name">{row.name}</p>
                                        <p className="cd-td-sub">Address: {row.address} Phone Number: {row.phone}</p>
                                        <p className="cd-td-sub">Email: {row.email}</p>
                                    </td>
                                    <td><span className={`cd-pill cd-pill-${row.emotion.toLowerCase().replace('_', '-')}`}>{row.emotion}</span></td>
                                    <td>{row.behavior}</td>
                                    <td><span className={`cd-pill cd-pill-${row.status.toLowerCase().replace('_', '-')}`}>{row.status}</span></td>
                                    <td style={{ textAlign: "center", fontWeight: 700 }}>{row.clarity}</td>
                                    <td style={{ textAlign: "center", fontWeight: 700 }}>{row.churn}</td>
                                    <td className="cd-td-summary">{row.summary}</td>
                                    <td style={{ textAlign: "center" }}>
                                        <button
                                            onClick={() => handleAnalyze(row.ticketId)}
                                            disabled={analyzingId === row.ticketId}
                                            style={{
                                                background: analyzingId === row.ticketId ? "#e5e7eb" : "#CAF301",
                                                color: "#0d2137",
                                                border: "none",
                                                borderRadius: 8,
                                                padding: "6px 14px",
                                                fontWeight: 700,
                                                fontSize: 12,
                                                cursor: analyzingId === row.ticketId ? "not-allowed" : "pointer",
                                                whiteSpace: "nowrap",
                                                transition: "opacity 0.2s",
                                                opacity: analyzingId === row.ticketId ? 0.6 : 1,
                                            }}
                                        >
                                            {analyzingId === row.ticketId ? "Analyzing..." : "⚡ Analyze"}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                            {analyticsData.length === 0 && (
                                <tr>
                                    <td colSpan={8} style={{ textAlign: "center", padding: "40px", color: "#6b7280" }}>
                                        No tickets found
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* ── AI Analysis Result Modal ── */}
            {analysisModal && (
                <div
                    style={{
                        position: "fixed", inset: 0,
                        background: "rgba(4,40,53,0.75)",
                        zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center",
                        backdropFilter: "blur(12px)",
                        animation: "cdBlurFadeIn 0.3s ease",
                    }}
                    onClick={() => setAnalysisModal(null)}
                >
                    <div
                        style={{
                            borderRadius: 28, padding: 0,
                            maxWidth: 700, width: "94%", maxHeight: "92vh", overflowY: "auto",
                            boxShadow: "0 40px 100px rgba(4,40,53,0.4), 0 0 0 1px rgba(255,255,255,0.08)",
                            background: "#f7f9fc",
                        }}
                        onClick={e => e.stopPropagation()}
                    >
                        {/* ── Hero Header ── */}
                        <div style={{
                            background: "linear-gradient(135deg, #042835 0%, #0a4a6e 60%, #137c9f 100%)",
                            borderRadius: "28px 28px 0 0",
                            padding: "32px 36px 28px",
                            position: "relative",
                            overflow: "hidden",
                        }}>
                            {/* decorative circles */}
                            <div style={{ position: "absolute", width: 220, height: 220, borderRadius: "50%", background: "rgba(202,243,1,0.06)", top: -60, right: -40, pointerEvents: "none" }} />
                            <div style={{ position: "absolute", width: 120, height: 120, borderRadius: "50%", background: "rgba(202,243,1,0.04)", bottom: -30, left: 60, pointerEvents: "none" }} />

                            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", position: "relative" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                                    <div style={{
                                        width: 52, height: 52, borderRadius: 16,
                                        background: "linear-gradient(135deg, #CAF301, #8ac33f)",
                                        display: "flex", alignItems: "center", justifyContent: "center",
                                        fontSize: 26, boxShadow: "0 8px 20px rgba(202,243,1,0.35)",
                                    }}>⚡</div>
                                    <div>
                                        <p style={{ margin: 0, fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: 1.5, color: "rgba(202,243,1,0.7)" }}>Natiq AI</p>
                                        <h2 style={{ margin: "4px 0 0", fontSize: 22, fontWeight: 800, color: "#fff", letterSpacing: -0.5 }}>Analysis Report</h2>
                                    </div>
                                </div>
                                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                    <span style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", fontFamily: "monospace", background: "rgba(255,255,255,0.07)", padding: "4px 10px", borderRadius: 8 }}>
                                        #{analysisModal.ticketId?.slice(-8)?.toUpperCase()}
                                    </span>
                                    <button onClick={() => setAnalysisModal(null)} style={{
                                        background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.15)",
                                        borderRadius: 10, padding: "7px 14px", cursor: "pointer",
                                        color: "#fff", fontSize: 13, fontWeight: 600,
                                    }}>✕</button>
                                </div>
                            </div>

                            {/* ── Big Score + Quick Stats ── */}
                            <div style={{ display: "flex", alignItems: "center", gap: 24, marginTop: 28 }}>
                                {/* Circular score */}
                                <div style={{ position: "relative", width: 88, height: 88, flexShrink: 0 }}>
                                    <svg width="88" height="88" viewBox="0 0 88 88">
                                        <circle cx="44" cy="44" r="36" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="8" />
                                        <circle cx="44" cy="44" r="36" fill="none"
                                            stroke="#CAF301" strokeWidth="8" strokeLinecap="round"
                                            strokeDasharray="226"
                                            strokeDashoffset={226 * (1 - Math.min(1, (analysisModal.result.communication_clarity_score ?? 0) / 10))}
                                            transform="rotate(-90 44 44)"
                                            style={{ transition: "stroke-dashoffset 1s cubic-bezier(0.34,1.56,0.64,1)" }}
                                        />
                                    </svg>
                                    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                                        <span style={{ fontSize: 22, fontWeight: 800, color: "#CAF301", lineHeight: 1 }}>
                                            {analysisModal.result.communication_clarity_score ?? "—"}
                                        </span>
                                        <span style={{ fontSize: 9, color: "rgba(255,255,255,0.5)", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5 }}>/10</span>
                                    </div>
                                </div>

                                <div style={{ flex: 1, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                                    {[
                                        { label: "Churn Risk", value: analysisModal.result.churn_prob != null ? `${Math.round(analysisModal.result.churn_prob * 100)}%` : "N/A", color: churnColor(analysisModal.result.churn_prob) },
                                        { label: "Satisfaction", value: analysisModal.result.customer_satisfaction || "N/A", color: "#CAF301" },
                                        { label: "Emotion", value: analysisModal.result.dominant_customer_emotion || "N/A", color: "#60d9fa" },
                                    ].map(({ label, value, color }) => (
                                        <div key={label} style={{ background: "rgba(255,255,255,0.07)", borderRadius: 14, padding: "12px 14px", backdropFilter: "blur(8px)" }}>
                                            <p style={{ margin: 0, fontSize: 10, color: "rgba(255,255,255,0.45)", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.8 }}>{label}</p>
                                            <p style={{ margin: "6px 0 0", fontSize: 15, fontWeight: 700, color, textTransform: "capitalize", lineHeight: 1.2 }}>{value}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* ── Body ── */}
                        <div style={{ padding: "24px 32px 32px", display: "flex", flexDirection: "column", gap: 16 }}>

                            {/* Emotion Trend */}
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                                <div style={{ background: "#fff", borderRadius: 18, padding: "18px 20px", border: "1px solid #e8f0e0", boxShadow: "0 2px 12px rgba(4,40,53,0.04)" }}>
                                    <p style={{ margin: 0, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, color: "#16a34a" }}>😊 Emotion Trend</p>
                                    <p style={{ margin: "10px 0 0", fontSize: 18, fontWeight: 700, color: "#042835", textTransform: "capitalize" }}>
                                        {emotionTrendLabel(analysisModal.result.emotion_trend)}
                                    </p>
                                </div>
                                <div style={{
                                    background: analysisModal.result.churn_prob >= 0.7 ? "linear-gradient(135deg,#fff5f5,#fff)" : analysisModal.result.churn_prob >= 0.4 ? "linear-gradient(135deg,#fffbeb,#fff)" : "linear-gradient(135deg,#f0fdf4,#fff)",
                                    borderRadius: 18, padding: "18px 20px",
                                    border: `1px solid ${analysisModal.result.churn_prob >= 0.7 ? "#fecaca" : analysisModal.result.churn_prob >= 0.4 ? "#fde68a" : "#bbf7d0"}`,
                                    boxShadow: "0 2px 12px rgba(4,40,53,0.04)"
                                }}>
                                    <p style={{ margin: 0, fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, color: churnColor(analysisModal.result.churn_prob) }}>⚠️ Churn Risk</p>
                                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
                                        <p style={{ margin: 0, fontSize: 28, fontWeight: 800, color: churnColor(analysisModal.result.churn_prob), lineHeight: 1 }}>
                                            {analysisModal.result.churn_prob != null ? `${Math.round(analysisModal.result.churn_prob * 100)}%` : "N/A"}
                                        </p>
                                        <div style={{ flex: 1 }}>
                                            <div style={{ height: 6, borderRadius: 100, background: "#e5e7eb", overflow: "hidden" }}>
                                                <div style={{ height: "100%", width: `${Math.round((analysisModal.result.churn_prob ?? 0) * 100)}%`, background: churnColor(analysisModal.result.churn_prob), borderRadius: 100, transition: "width 1s ease" }} />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Agent Behavior */}
                            {analysisModal.result.agent_behavior && (
                                <div style={{ background: "#fff", borderRadius: 18, padding: "20px 22px", border: "1px solid #e6e9ed", boxShadow: "0 2px 12px rgba(4,40,53,0.04)" }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                                        <div style={{ width: 28, height: 28, borderRadius: 8, background: "#f0f4ff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>🧑‍💼</div>
                                        <p style={{ margin: 0, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, color: "#4f46e5" }}>Agent Behavior</p>
                                    </div>
                                    <p style={{ margin: 0, fontSize: 14, color: "#374151", lineHeight: 1.7 }}>{analysisModal.result.agent_behavior}</p>
                                </div>
                            )}

                            {/* Conversation Summary */}
                            {analysisModal.result.conversation_summary && (
                                <div style={{
                                    background: "linear-gradient(135deg, #042835, #0a3d55)",
                                    borderRadius: 18, padding: "20px 22px",
                                    boxShadow: "0 8px 24px rgba(4,40,53,0.15)",
                                    position: "relative", overflow: "hidden",
                                }}>
                                    <div style={{ position: "absolute", width: 150, height: 150, borderRadius: "50%", background: "rgba(202,243,1,0.05)", top: -40, right: -20, pointerEvents: "none" }} />
                                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                                        <div style={{ width: 28, height: 28, borderRadius: 8, background: "rgba(202,243,1,0.15)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>📋</div>
                                        <p style={{ margin: 0, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1, color: "#CAF301" }}>Conversation Summary</p>
                                    </div>
                                    <p style={{ margin: 0, fontSize: 14, color: "rgba(255,255,255,0.82)", lineHeight: 1.7, position: "relative" }}>{analysisModal.result.conversation_summary}</p>
                                </div>
                            )}

                            {/* Footer */}
                            <div style={{ display: "flex", justifyContent: "flex-end", paddingTop: 4 }}>
                                <button onClick={() => setAnalysisModal(null)} style={{
                                    background: "linear-gradient(135deg, #042835, #0a4a6e)",
                                    color: "#CAF301", border: "none", borderRadius: 12,
                                    padding: "12px 28px", fontWeight: 700, fontSize: 14,
                                    cursor: "pointer", boxShadow: "0 8px 20px rgba(4,40,53,0.25)",
                                }}>
                                    Close Report
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
export default function TeamLeaderDashboard() {
    const [searchParams, setSearchParams] = useSearchParams();
    const activeNav = searchParams.get("tab") || "Dashboard";
    const currentAgentId = searchParams.get("agentId");
    const [perfPeriod, setPerfPeriod] = useState('Weekly');
    const tlUser = getAgentUser();
    const [dashboardData, setDashboardData] = useState(null);
    const [agents, setAgents] = useState([]);
    const [loadingData, setLoadingData] = useState(true);

    const loadDashboard = useCallback(async () => {
        setLoadingData(true);
        try {
            const [dash, agts] = await Promise.all([teamLeaderApi.getDashboard(), teamLeaderApi.getAgents()]);
            setDashboardData(dash);
            setAgents(agts);
        } catch (e) { console.error("Failed to load TL dashboard", e); }
        finally { setLoadingData(false); }
    }, []);

    useEffect(() => { loadDashboard(); }, [loadDashboard]);

    const selectedAgentPerformance = agents.find(a => String(a._id) === String(currentAgentId)) || null;
    const handleSelectAgent = (agent) => setSearchParams({ tab: 'Team', agentId: agent._id });
    const handleNavClick = (key) => {
        if (key === "Logout") { localStorage.clear(); window.location.href = '/'; return; }
        if (key === 'Team' && currentAgentId) setSearchParams({ tab: key, agentId: currentAgentId });
        else setSearchParams({ tab: key });
    };

    return (
        <div className="cd-layout">
            <aside className="cd-sidebar">
                <div className="cd-sidebar-logo" onClick={() => setSearchParams({})} style={{ cursor: 'pointer' }}>
                    <img src={logo} alt="NATIQ" />
                </div>
                <nav className="cd-sidebar-nav">
                    <p className="cd-nav-label">Menu</p>
                    <ul className="cd-nav-list">
                        {MENU_KEYS.map(({ key, Icon }) => (
                            <li key={key} className={`cd-nav-item${activeNav === key ? ' cd-nav-active' : ''}`} onClick={() => handleNavClick(key)}>
                                <Icon className="cd-nav-icon" /><span className="cd-nav-text">{key}</span>
                            </li>
                        ))}
                    </ul>
                    <p className="cd-nav-label">General</p>
                    <ul className="cd-nav-list">
                        {GENERAL_KEYS.map(({ key, Icon }) => (
                            <li key={key} className={`cd-nav-item${activeNav === key ? ' cd-nav-active' : ''}`} onClick={() => handleNavClick(key)}>
                                <Icon className="cd-nav-icon" /><span className="cd-nav-text">{key}</span>
                            </li>
                        ))}
                    </ul>
                </nav>
            </aside>
            <div className="cd-right-panel">
                <header className="cd-topbar">
                    <div className="cd-topbar-left">
                        <div className="cd-search-wrap">
                            <MagnifyingGlassIcon className="cd-search-icon" />
                            <input className="cd-search" type="text" placeholder="Search task" />
                        </div>
                    </div>
                    <div className="cd-topbar-actions">
                        <div className="cd-user-info" style={{ cursor: 'pointer' }}>
                            <div className="cd-avatar">{tlUser.avatar ? <img src={tlUser.avatar} alt="avatar" /> : tlUser.initials}</div>
                            <div className="cd-user-text">
                                <span className="cd-user-name">{tlUser.name}</span>
                                <span className="cd-user-email">Supervisor</span>
                            </div>
                        </div>
                    </div>
                </header>
                <main className="cd-main" style={{ overflow: activeNav === 'Tickets' ? 'hidden' : undefined, padding: activeNav === 'Tickets' ? 0 : undefined }}>
                    {selectedAgentPerformance ? (
                        <AgentPerformanceView agent={selectedAgentPerformance} onBack={() => setSearchParams({ tab: 'Team' })} period={perfPeriod} setPeriod={setPerfPeriod} />
                    ) : (
                        <>
                            {activeNav === "Dashboard" && <DashboardView dashboardData={dashboardData} loading={loadingData} />}
                            {activeNav === "Team" && <TeamView agents={agents} loading={loadingData} onSelectAgent={handleSelectAgent} />}
                            {activeNav === "Queue" && <QueueManagementView agents={agents} />}
                            {activeNav === "Tickets" && <TicketsView agents={agents} />}
                            {activeNav === "Calls" && <CallsView agents={agents} />}
                            {activeNav === "Analytics" && <AnalyticsView />}
                        </>
                    )}
                </main>
            </div>
        </div>
    );
}
