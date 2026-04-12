import { useState, useRef, useEffect } from "react";
import logo from "../../assets/logo.png";
import "./NatiqDashboard.css";
import {
    Squares2X2Icon,
    ClipboardDocumentListIcon,
    CalendarDaysIcon,
    ChartBarIcon,
    UserGroupIcon,
    Cog6ToothIcon,
    ArrowRightOnRectangleIcon,
    MagnifyingGlassIcon,
    EnvelopeIcon,
    BellIcon,
    ArrowTopRightOnSquareIcon,
    ArrowUpRightIcon,
    ChevronDownIcon,
    StarIcon,
    PlusIcon,
    PencilSquareIcon,
    MicrophoneIcon,
} from "@heroicons/react/24/outline";
import { StarIcon as StarSolid } from "@heroicons/react/24/solid";

const MOCK_USER = {
    name: "Mohamed Haitham",
    email: "Mohamedziad921@gmail.com",
    initials: "MH",
    avatar: null,
};

const MOCK_CHANNELS = [
    { name: "Instagram", percent: 40 },
    { name: "Whats's app", percent: 50 },
    { name: "Facebook", percent: 10 },
];



const MENU_ITEMS = [
    { key: "Dashboard", Icon: Squares2X2Icon },
    { key: "Tickets", Icon: ClipboardDocumentListIcon, badge: "+17" },
    { key: "Calendar", Icon: CalendarDaysIcon },
    { key: "Analytics", Icon: ChartBarIcon },
    { key: "Team", Icon: UserGroupIcon },
];

const CHANNELS = ["instagram", "whatsapp", "facebook"];

const MOCK_TICKETS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    name: "Mohamed Haitham",
    preview: "I want to talk to your manger please",
    time: `10:${String(30 + i).padStart(2, "0")}`,
    unread: i % 4 === 0,
    status: i % 3 === 0 ? "pending" : i % 3 === 1 ? "opened" : "closed",
    initials: "MH",
    channel: CHANNELS[i % 3],
}));

/* SVG brand icons for each channel */
function ChannelIcon({ channel, className }) {
    if (channel === "instagram") return (
        <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <radialGradient id="ig-grad" cx="30%" cy="107%" r="150%">
                    <stop offset="0%" stopColor="#fdf497" />
                    <stop offset="10%" stopColor="#fdf497" />
                    <stop offset="50%" stopColor="#fd5949" />
                    <stop offset="68%" stopColor="#d6249f" />
                    <stop offset="100%" stopColor="#285AEB" />
                </radialGradient>
            </defs>
            <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig-grad)" />
            <circle cx="12" cy="12" r="4.5" stroke="#fff" strokeWidth="1.8" fill="none" />
            <circle cx="17.2" cy="6.8" r="1.1" fill="#fff" />
        </svg>
    );
    if (channel === "whatsapp") return (
        <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="2" y="2" width="20" height="20" rx="6" fill="#25D366" />
            <path d="M12 6.5a5.5 5.5 0 0 1 4.77 8.22l.67 2.45-2.52-.66A5.5 5.5 0 1 1 12 6.5z" fill="#fff" />
            <path d="M10 10.5c.2.4.42.8.7 1.14l.7.7c.35.27.73.5 1.14.67l.38-.38c.15-.15.37-.2.57-.13.44.17.9.28 1.37.32.25.02.44.23.44.48v1.2c0 .26-.21.47-.47.46A6.5 6.5 0 0 1 8.5 9.47c0-.26.2-.47.46-.47h1.2c.25 0 .46.2.48.44.04.47.15.93.32 1.37.07.2.02.42-.13.57l-.33.32z" fill="#25D366" />
        </svg>
    );
    if (channel === "facebook") return (
        <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="2" y="2" width="20" height="20" rx="6" fill="#1877F2" />
            <path d="M13.5 12.5h1.75l.25-2H13.5v-1c0-.55.27-1 1.13-1H15.5V6.72A13.7 13.7 0 0 0 13.7 6.5c-1.84 0-3.04 1.1-3.04 3.1v1.9H9v2h1.66V18h2.34v-5.5z" fill="#fff" />
        </svg>
    );
    return null;
}

const MOCK_MESSAGES = [
    { id: 1, from: "customer", text: "Hi, I booked a ticket but I didn't receive the confirmation email." },
    { id: 2, from: "agent", text: "No problem. Could you please share your booking number or email?" },
    { id: 3, from: "customer", text: "I used this email: example@email.com" },
    { id: 4, from: "agent", text: "Thank you. I've found your booking and I'll resend the confirmation now." },
    { id: 5, from: "customer", text: "Great, thank you." },
    { id: 6, from: "agent", text: "You're welcome! Let us know if you need any further help. 😊" },
    { id: 7, from: "customer", text: "I want to talk to your manger please." },
];

const GENERAL_ITEMS = [
    { key: "Settings", Icon: Cog6ToothIcon },
    { key: "Logout", Icon: ArrowRightOnRectangleIcon },
];

/* Sparkline-style SVG polyline chart (static points) */
const CHART_POINTS_DARK = "30,110 60,90 90,100 120,80 150,70 180,85 210,60 240,55 270,40 300,50 330,35 360,30";
const CHART_POINTS_LIME = "30,120 60,105 90,95 120,100 150,85 180,75 210,80 240,65 270,50 300,45 330,55 360,40";
const CHART_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
const CHART_Y = [2500, 2000, 1500, 1000, 500, "00"];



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
                        <div
                            key={o}
                            className={`cd-period-option${value === o ? " cd-period-active" : ""}`}
                            onClick={() => { onChange(o); setOpen(false); }}
                        >
                            {o}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function StatCardLight({ title, value, note, period, onPeriodChange }) {
    return (
        <div className="cd-stat-card">
            <div className="cd-stat-card-header">
                <p className="cd-stat-title">{title}</p>
                <div className="cd-stat-header-right">
                    {period && <PeriodDropdown value={period} onChange={onPeriodChange} />}
                    <span className="cd-stat-ext-link">
                        <ArrowTopRightOnSquareIcon className="cd-ext-icon" />
                    </span>
                </div>
            </div>
            <p className="cd-stat-value">{value}</p>
            <p className="cd-stat-note">
                <span className="cd-note-badge">6+</span> {note}
            </p>
        </div>
    );
}

function StatCardDark({ title, value, note, period, onPeriodChange }) {
    return (
        <div className="cd-stat-card cd-stat-card-dark">
            <div className="cd-stat-card-header">
                <p className="cd-stat-title">{title}</p>
                <div className="cd-stat-header-right">
                    {period && <PeriodDropdown value={period} onChange={onPeriodChange} />}
                    <span className="cd-stat-ext-link">
                        <ArrowTopRightOnSquareIcon className="cd-ext-icon" />
                    </span>
                </div>
            </div>
            <p className="cd-stat-value">{value}</p>
            <p className="cd-stat-note">
                <span className="cd-note-badge cd-note-badge-lime">6+</span> {note}
            </p>
        </div>
    );
}

function TicketsView() {
    const [filter, setFilter] = useState("Pending");
    const [view, setView] = useState("Tickets");
    const [selectedId, setSelectedId] = useState(1);
    const [inputMsg, setInputMsg] = useState("");
    const messagesEndRef = useRef(null);

    const filters = ["Pending", "Opened", "Closed"];
    const filterColor = { Pending: "cd-pill-pending", Opened: "cd-pill-opened", Closed: "cd-pill-closed" };

    const selectedTicket = MOCK_TICKETS.find((t) => t.id === selectedId);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [selectedId]);

    return (
        <div className="cd-tkt-layout">

            {/* ── Left: ticket list ── */}
            <div className="cd-tkt-left">
                <div className="cd-tkt-list-header">
                    <div className="cd-tkt-filters">
                        {filters.map((f) => (
                            <button
                                key={f}
                                className={`cd-tkt-pill ${filterColor[f]}${filter === f ? " cd-tkt-pill-active" : ""}`}
                                onClick={() => setFilter(f)}
                            >
                                {f}
                            </button>
                        ))}
                    </div>
                    <div className="cd-tkt-view-toggle">
                        {["Tickets", "All"].map((v) => (
                            <button
                                key={v}
                                className={`cd-tkt-toggle-btn${view === v ? " cd-tkt-toggle-active" : ""}`}
                                onClick={() => setView(v)}
                            >
                                {v}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="cd-tkt-list">
                    {MOCK_TICKETS.map((t) => (
                        <div
                            key={t.id}
                            className={`cd-tkt-row${selectedId === t.id ? " cd-tkt-row-active" : ""}`}
                            onClick={() => setSelectedId(t.id)}
                        >
                            <div className="cd-tkt-avatar">{t.initials}</div>
                            <div className="cd-tkt-info">
                                <span className="cd-tkt-name">{t.name}</span>
                                <span className="cd-tkt-preview">{t.preview}</span>
                            </div>
                            <div className="cd-tkt-meta">
                                <span className="cd-tkt-time">{t.time}</span>
                                <div className="cd-tkt-icons">
                                    {t.unread && <span className="cd-tkt-unread-dot" />}
                                    <EnvelopeIcon className="cd-tkt-icon" />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* ── Right: chat view ── */}
            <div className="cd-tkt-right">
                {/* Chat header */}
                <div className="cd-chat-header">
                    <div className="cd-chat-header-user">
                        <div className="cd-chat-avatar">{selectedTicket?.initials}</div>
                        <div className="cd-chat-user-info">
                            <span className="cd-chat-name">{selectedTicket?.name}</span>
                            <span className="cd-chat-status">Online</span>
                        </div>
                    </div>
                    <ChannelIcon channel={selectedTicket?.channel} className="cd-chat-channel-icon" />
                </div>

                {/* Messages */}
                <div className="cd-chat-messages">
                    {MOCK_MESSAGES.map((msg) => (
                        <div key={msg.id} className={`cd-msg-row cd-msg-${msg.from}`}>
                            <div className={`cd-msg-bubble cd-bubble-${msg.from}`}>
                                {msg.text}
                            </div>
                        </div>
                    ))}
                    <div ref={messagesEndRef} />
                </div>

                {/* Input bar */}
                <div className="cd-chat-input-bar">
                    <button className="cd-chat-plus-btn">
                        <PlusIcon className="cd-chat-plus-icon" />
                    </button>
                    <input
                        className="cd-chat-input"
                        type="text"
                        placeholder="Type a meesage"
                        value={inputMsg}
                        onChange={(e) => setInputMsg(e.target.value)}
                    />
                    <div className="cd-chat-input-actions">
                        <button className="cd-icon-btn"><PencilSquareIcon className="cd-chat-action-icon" /></button>
                        <button className="cd-icon-btn"><MicrophoneIcon className="cd-chat-action-icon" /></button>
                    </div>
                </div>
            </div>

        </div>
    );
}

const MOCK_ANALYTICS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    name: i % 2 === 0 ? "Mohamed Haitham Ali" : "Ahmed Yassin",
    address: "Taba St.",
    phone: "01068719873",
    email: "Mohamedziad921@gmail.com",
    emotion: i % 3 === 0 ? "Happy" : i % 3 === 1 ? "Neutral" : "Angry",
    behavior: "Helpful and informative",
    status: i % 2 === 0 ? "Resolved" : "Pending",
    clarity: i % 2 === 0 ? 5 : 4,
    satisfaction: i % 3 === 0 ? "High" : i % 3 === 1 ? "Medium" : "Low",
    churn: i % 3 === 0 ? "0.1" : "0.5",
    summary: "Customer inquired about recycled Tommy Hilfiger Jeans and US manufacturing."
}));

function AnalyticsView() {
    const [filter, setFilter] = useState("All Tickets");
    const [filterOpen, setFilterOpen] = useState(false);

    const filteredData = MOCK_ANALYTICS.filter(item => {
        if (filter === "All Tickets") return true;
        if (filter === "Resolved" || filter === "Pending") return item.status === filter;
        if (filter === "High Emotion") return item.emotion === "Happy";
        if (filter === "Low Emotion") return item.emotion === "Angry";
        return true;
    });

    const filterOptions = ["All Tickets", "Resolved", "Pending", "High Emotion", "Low Emotion"];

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
                            {filter} <ChevronDownIcon className="cd-chevron-sm" style={{marginLeft:4}}/>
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
                            </tr>
                        </thead>
                        <tbody>
                            {filteredData.map((row) => (
                                <tr key={row.id}>
                                    <td className="cd-td-user">
                                        <p className="cd-td-name">{row.name}</p>
                                        <p className="cd-td-sub">Address: {row.address} Phone Number: {row.phone}</p>
                                        <p className="cd-td-sub">Email: {row.email}</p>
                                    </td>
                                    <td><span className={`cd-pill cd-pill-${row.emotion.toLowerCase()}`}>{row.emotion}</span></td>
                                    <td>{row.behavior}</td>
                                    <td><span className={`cd-pill cd-pill-${row.status.toLowerCase()}`}>{row.status}</span></td>
                                    <td style={{textAlign: "center", fontWeight: 700}}>{row.clarity}</td>
                                    <td style={{textAlign: "center", fontWeight: 700}}>{row.churn}</td>
                                    <td className="cd-td-summary">{row.summary}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

function NatiqDashboard() {
    const [activeNav, setActiveNav] = useState("Dashboard");
    const [period, setPeriod] = useState("Monthly");

    const [trackerTime, setTrackerTime] = useState(5425); // 01:30:25
    const [trackerActive, setTrackerActive] = useState(false);

    useEffect(() => {
        let interval = null;
        if (trackerActive) {
            interval = setInterval(() => {
                setTrackerTime((t) => t + 1);
            }, 1000);
        } else {
            clearInterval(interval);
        }
        return () => clearInterval(interval);
    }, [trackerActive]);

    const formatTime = (totalSecs) => {
        const h = Math.floor(totalSecs / 3600);
        const m = Math.floor((totalSecs % 3600) / 60);
        const s = totalSecs % 60;
        return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    };

    return (
        <div className="cd-layout">

            {/* ── Sidebar ── */}
            <aside className="cd-sidebar">
                <div className="cd-sidebar-logo">
                    <img src={logo} alt="NATIQ" />
                </div>

                <nav className="cd-sidebar-nav">
                    <p className="cd-nav-label">MENU</p>
                    <ul className="cd-nav-list">
                        {MENU_ITEMS.map(({ key, Icon, badge }) => (
                            <li
                                key={key}
                                className={`cd-nav-item${activeNav === key ? " cd-nav-active" : ""}`}
                                onClick={() => setActiveNav(key)}
                            >
                                <Icon className="cd-nav-icon" />
                                <span className="cd-nav-text">{key}</span>
                                {badge && <span className="cd-badge">{badge}</span>}
                            </li>
                        ))}
                    </ul>

                    <p className="cd-nav-label">GENERAL</p>
                    <ul className="cd-nav-list">
                        {GENERAL_ITEMS.map(({ key, Icon }) => (
                            <li
                                key={key}
                                className={`cd-nav-item${activeNav === key ? " cd-nav-active" : ""}`}
                                onClick={() => setActiveNav(key)}
                            >
                                <Icon className="cd-nav-icon" />
                                <span className="cd-nav-text">{key}</span>
                            </li>
                        ))}
                    </ul>
                </nav>
            </aside>

            {/* ── Right Panel ── */}
            <div className="cd-right-panel">

                {/* ── Top Bar ── */}
                <header className="cd-topbar">
                    <div className="cd-search-wrap">
                        <MagnifyingGlassIcon className="cd-search-icon" />
                        <input className="cd-search" type="text" placeholder="Search task" />
                    </div>

                    <div className="cd-topbar-actions">
                        <button className="cd-icon-btn" aria-label="Mail">
                            <EnvelopeIcon className="cd-topbar-icon" />
                        </button>
                        <button className="cd-icon-btn" aria-label="Notifications">
                            <BellIcon className="cd-topbar-icon" />
                        </button>
                        <div className="cd-user-info">
                            <div className="cd-avatar">
                                {MOCK_USER.avatar
                                    ? <img src={MOCK_USER.avatar} alt="avatar" />
                                    : MOCK_USER.initials}
                            </div>
                            <div className="cd-user-text">
                                <span className="cd-user-name">{MOCK_USER.name}</span>
                                <span className="cd-user-email">{MOCK_USER.email}</span>
                            </div>
                        </div>
                    </div>
                </header>

                {/* ── Main Content ── */}
                <main className="cd-main">

                    {/* ── Tickets view ── */}
                    {activeNav === "Tickets" && <TicketsView />}

                    {/* ── Analytics view ── */}
                    {activeNav === "Analytics" && <AnalyticsView />}

                    {/* ── Dashboard view ── */}
                    {activeNav !== "Tickets" && activeNav !== "Analytics" && <>
                        <div className="cd-page-heading">
                            <h1>Dashboard</h1>
                            <p>Plan, prioritize, and accomplish your tasks with Natiq.</p>
                        </div>

                        {/* ── Row 1: 4 stat cards ── */}
                        <div className="cd-row1">
                            <StatCardDark
                                title="Flagged Tickets"
                                value="1,744"
                                note="Increased from last month"

                            />
                            <StatCardLight
                                title="Pending Tickets"
                                value="24"
                                note="Increased from last month"

                            />
                            <StatCardLight
                                title="Avg. Late replay for the MSG"
                                value="5s"
                                note="Increased from last month"
                            />
                            <StatCardLight
                                title="Avg. Call Duration"
                                value="1:36s"
                                note="Increased from last month"
                            />
                        </div>

                        {/* ── Row 2: Statistics chart + Tickets assigned + Statistics tickets ── */}
                        <div className="cd-row2">

                            {/* Statistics line chart */}
                            <div className="cd-chart-big-card">
                                <div className="cd-chart-big-header">
                                    <div>
                                        <p className="cd-chart-big-title">Statistics</p>
                                        <p className="cd-chart-big-sub">May 2022</p>
                                    </div>
                                    <PeriodDropdown value={period} onChange={setPeriod} />
                                </div>
                                <div className="cd-chart-area">
                                    <svg viewBox="0 0 390 140" className="cd-line-chart" preserveAspectRatio="none">
                                        {/* Y-axis labels */}
                                        {CHART_Y.map((v, i) => (
                                            <text key={i} x="0" y={10 + i * 26} fontSize="9" fill="#aaa">{v}</text>
                                        ))}
                                        {/* Dark line */}
                                        <polyline
                                            points={CHART_POINTS_DARK}
                                            fill="none"
                                            stroke="#042835"
                                            strokeWidth="2"
                                            strokeLinejoin="round"
                                        />
                                        {/* Lime line */}
                                        <polyline
                                            points={CHART_POINTS_LIME}
                                            fill="none"
                                            stroke="#CAF301"
                                            strokeWidth="2"
                                            strokeLinejoin="round"
                                        />
                                        {/* Tooltip dot on lime line */}
                                        <circle cx="150" cy="85" r="4" fill="#042835" />
                                        <rect x="128" y="68" width="44" height="16" rx="4" fill="#042835" />
                                        <text x="150" y="80" fontSize="9" fill="#fff" textAnchor="middle">Fri: 2500</text>
                                    </svg>
                                    {/* X-axis months */}
                                    <div className="cd-chart-xaxis">
                                        {CHART_MONTHS.map((m) => (
                                            <span key={m}>{m}</span>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Reminders */}
                            <div className="cd-reminders-card">
                                <p className="cd-reminders-title">Reminders</p>
                                <p className="cd-reminders-text">
                                    Check will your tasks and make sure that you are doing well!
                                </p>
                                <p className="cd-reminders-time">Last task you have done yesterday at 3pm</p>
                                <button className="cd-reminders-btn">Go to tasks</button>
                            </div>

                            {/* Statistics Tickets bar chart */}
                            <div className="cd-chart-card">
                                <p className="cd-chart-title">Statistics Tickets</p>
                                {MOCK_CHANNELS.map((ch) => (
                                    <div key={ch.name} className="cd-bar-row">
                                        <span className="cd-bar-label">{ch.name}</span>
                                        <div className="cd-bar-track">
                                            <div className="cd-bar-fill" style={{ width: ch.percent + "%" }} />
                                        </div>
                                        <span className="cd-bar-pct">{ch.percent}%</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* ── Row 3: Meetings + Feedback + Agents + Worked Time ── */}
                        <div className="cd-row3">

                            {/* Goal Tickets */}
                            <div className="cd-goal-tickets-card">
                                <div className="cd-goal-tickets-header">
                                    <p className="cd-goal-tickets-title">Goal Tickets 500</p>
                                    <button className="cd-goal-link">
                                        <ArrowUpRightIcon className="cd-icon-link" />
                                    </button>
                                </div>
                                <div className="cd-goal-tickets-value">125</div>
                                <div className="cd-goal-tickets-footer">
                                    <p className="cd-goal-note">
                                        <span className="cd-note-badge">6+</span> Increased from last month
                                    </p>
                                    <span className="cd-goal-tickets-pct">25% Completed</span>
                                </div>
                            </div>

                            {/* Avg Feedback */}
                            <div className="cd-feedback-card">
                                <div className="cd-feedback-header">
                                    <p className="cd-feedback-title">Avg. Feedback</p>
                                    <button className="cd-goal-link">
                                        <ArrowUpRightIcon className="cd-icon-link" />
                                    </button>
                                </div>
                                <div className="cd-stars">
                                    <svg width="0" height="0" style={{ position: "absolute" }}>
                                        <defs>
                                            <linearGradient id="star-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                                                <stop offset="0%" stopColor="#3e622b" />
                                                <stop offset="100%" stopColor="#8ac33f" />
                                            </linearGradient>
                                        </defs>
                                    </svg>
                                    {[1, 2, 3, 4, 5].map((s) => {
                                        if (s <= 3) return <StarSolid key={s} className="cd-star" style={{ fill: "url(#star-grad)" }} />;
                                        if (s === 4) return (
                                            <div key={s} className="cd-star-half-wrap">
                                                <StarIcon className="cd-star cd-star-empty" style={{ position: "absolute", zIndex: 2 }} />
                                                <div style={{ width: "50%", overflow: "hidden", position: "absolute", left: 0, top: 0, bottom: 0, zIndex: 1 }}>
                                                    <StarSolid className="cd-star" style={{ fill: "url(#star-grad)", position: "absolute", left: 0 }} />
                                                </div>
                                            </div>
                                        );
                                        return <StarIcon key={s} className="cd-star cd-star-empty" />;
                                    })}
                                </div>
                                <p className="cd-stat-note" style={{ marginTop: 8 }}>
                                    <span className="cd-note-badge">6+</span> Increased from last month
                                </p>
                            </div>

                            {/* CAST */}
                            <div className="cd-cast-card">
                                <div className="cd-cast-header">
                                    <p className="cd-cast-title">CAST</p>
                                </div>
                                <div className="cd-cast-body">
                                    <div className="cd-cast-chart-wrap">
                                        <svg viewBox="0 0 120 120" className="cd-cast-svg">
                                            <circle cx="60" cy="60" r="46" fill="none" stroke="#e6e9ed" strokeWidth="11" />
                                            <circle cx="60" cy="60" r="46" fill="none" stroke="#137c9f" strokeWidth="11" strokeLinecap="round" strokeDasharray="210 289" />
                                            <circle cx="60" cy="60" r="46" fill="none" stroke="#042835" strokeWidth="11" strokeLinecap="round" strokeDasharray="125 289" />
                                        </svg>
                                        <div className="cd-cast-chart-info">
                                            <div className="cd-cast-chart-icon">
                                                <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="#aaa" strokeWidth="2">
                                                    <circle cx="8" cy="8" r="5" />
                                                    <circle cx="8" cy="8" r="1.5" fill="#aaa" />
                                                </svg>
                                            </div>
                                            <p className="cd-cast-chart-val">41%</p>
                                            <p className="cd-cast-chart-sub">Target 45%</p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Time Tracker */}
                            <div className="cd-timetracker-card">
                                <p className="cd-timetracker-title">Time Tracker</p>
                                <p className="cd-timetracker-time">{formatTime(trackerTime)}</p>
                                <div className="cd-timetracker-actions">
                                    <button 
                                        className="cd-tt-btn cd-tt-pause"
                                        onClick={() => setTrackerActive(!trackerActive)}
                                    >
                                        {trackerActive ? (
                                            <>
                                                <b className="cd-tt-pause-bar"></b>
                                                <b className="cd-tt-pause-bar"></b>
                                            </>
                                        ) : (
                                            <b className="cd-tt-play-triangle"></b>
                                        )}
                                    </button>
                                    <button 
                                        className="cd-tt-btn cd-tt-stop"
                                        onClick={() => { setTrackerActive(false); setTrackerTime(0); }}
                                    >
                                        <b className="cd-tt-stop-square"></b>
                                    </button>
                                </div>
                            </div>

                        </div>
                        {/* end row 3 */}
                    </>}

                </main>
            </div>

        </div>
    );
}

export default NatiqDashboard;
