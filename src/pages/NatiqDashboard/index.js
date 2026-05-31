import { useState, useRef, useEffect, useCallback, useMemo, memo } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { io } from "socket.io-client";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer } from 'recharts';
import logo from "../../assets/logo.png";
import { agentApi } from "../../services/agentApi";
import "./NatiqDashboard.css";
import {
    Squares2X2Icon,
    ClipboardDocumentListIcon,
    CalendarDaysIcon,
    Cog6ToothIcon,
    ArrowRightOnRectangleIcon,
    MagnifyingGlassIcon,
    EnvelopeIcon,
    BellIcon,
    ArrowTopRightOnSquareIcon,
    ArrowUpRightIcon,
    ChevronDownIcon,
    ChevronLeftIcon,
    ChevronRightIcon,
    StarIcon,
    PlusIcon,
    MicrophoneIcon,
    PaperAirplaneIcon,
    EllipsisHorizontalIcon,
    HashtagIcon,
    ClockIcon,
    ChatBubbleLeftRightIcon,
    NoSymbolIcon,
    PhoneIcon,
    PhoneXMarkIcon,
    CheckCircleIcon,
    TrashIcon,
    XMarkIcon,
    FlagIcon,
    TicketIcon,
    BoltIcon,
    ClipboardDocumentCheckIcon,
} from "@heroicons/react/24/outline";
import { StarIcon as StarSolid } from "@heroicons/react/24/solid";

/* ── Helper: get logged-in agent from localStorage ── */
function getAgentUser() {
    try {
        const raw = localStorage.getItem("agent_user");
        if (raw) {
            const u = JSON.parse(raw);
            const nameParts = (u.name || "Agent").split(" ");
            const initials = nameParts.map((p) => p[0]).join("").toUpperCase().slice(0, 2);
            return {
                name: u.name || "Agent",
                email: u.email || "",
                initials,
                avatar: u.profileImage || null,
                id: u._id || u.id || null,
            };
        }
    } catch (e) { /* ignore */ }
    return { name: "Agent", email: "", initials: "AG", avatar: null, id: null };
}

/* ── Count-up animation hook ── */
function useCountUp(target, loading, duration = 800) {
    const [display, setDisplay] = useState(0);
    const rafRef = useRef(null);
    useEffect(() => {
        if (loading || target == null) return;
        const numTarget = parseFloat(target) || 0;
        if (numTarget === 0) { setDisplay(0); return; }
        const start = performance.now();
        const tick = (now) => {
            const elapsed = now - start;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            setDisplay(Math.round(numTarget * eased));
            if (progress < 1) rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafRef.current);
    }, [target, loading, duration]);
    return display;
}

/* ── Chart helpers ── */
function filterByPeriod(seriesData, period) {
    if (!seriesData || seriesData.length === 0) return [];
    if (period === 'Weekly') return seriesData.slice(-7);
    if (period === 'Yearly') {
        const buckets = [];
        for (let i = 0; i < seriesData.length; i += 7) {
            const chunk = seriesData.slice(i, i + 7);
            const total = chunk.reduce((s, d) => s + (d.count || 0), 0);
            buckets.push({ date: chunk[0].date, count: total });
        }
        return buckets;
    }
    return seriesData;
}

function buildChartPoints(seriesData, sharedMax) {
    if (!seriesData || seriesData.length === 0) return '';
    const svgH = 130, svgTop = 10, svgLeft = 28, svgRight = 375;
    const max = sharedMax || Math.max(...seriesData.map(d => d.count || 0), 1);
    return seriesData.map((d, i) => {
        const x = svgLeft + (i / (seriesData.length - 1 || 1)) * (svgRight - svgLeft);
        const y = svgH - ((d.count || 0) / max) * (svgH - svgTop);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
}

const CHANNELS_LIST = ["instagram", "whatsapp", "telegram", "facebook"];

const MENU_KEYS = [
    { key: "Dashboard", Icon: Squares2X2Icon },
    { key: "Tickets", Icon: ClipboardDocumentListIcon, hasBadge: true },
    { key: "Calls", Icon: PhoneIcon, hasCallBadge: true },
    { key: "Calendar", Icon: CalendarDaysIcon },
    { key: "Analytics", Icon: ArrowUpRightIcon },
];
const GENERAL_KEYS = [
    { key: "Settings", Icon: Cog6ToothIcon },
    { key: "Logout", Icon: ArrowRightOnRectangleIcon },
];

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
    if (channel === "telegram") return (
        <svg className={className} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="2" y="2" width="20" height="20" rx="6" fill="#0088cc" />
            <path d="M7 12.35l5.5 2.1 2.3-1.15V13.3l-2.3 1.15-5.5-2.1V11.2l9-3.4 1.2 5.6-2.2 1.1-1-.55L7 11.2v1.15z" fill="#fff" opacity="0.4" />
            <path d="M17.2 8L7 11.8l3 1.4.7 3.2 1.6-1.5 3.3 2.5 1.6-9.4z" fill="#fff" />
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

function StatCardLight({ title, value, note, badge, period, onPeriodChange, loading, pulseKey, style, icon: Icon, accent, onClick }) {
    const numericTarget = (!loading && value !== null && value !== undefined && /^\d+$/.test(String(value).trim()))
        ? parseFloat(value) : null;
    const animated = useCountUp(numericTarget, loading);
    const isEmpty = !loading && (value === 0 || value === '0' || value === '' || value == null);
    const displayValue = loading ? null
        : numericTarget !== null ? animated.toLocaleString()
            : isEmpty ? '—'
                : value;

    return (
        <div className="cd-stat-card cd-stat-card--animated" style={{ ...style, '--accent': accent || '#CAF301', cursor: onClick ? 'pointer' : 'default' }} onClick={onClick}>
            <div className="cd-stat-card-accent-bar" />
            <div className="cd-stat-card-header">
                <div className="cd-stat-title-row">
                    {Icon && (
                        <div className="cd-stat-icon-wrap" style={{ background: accent ? `${accent}18` : 'rgba(202,243,1,0.12)', border: `1px solid ${accent || '#CAF301'}30` }}>
                            <Icon className="cd-stat-icon" style={{ color: accent || '#3e622b' }} />
                        </div>
                    )}
                    <p className="cd-stat-title">{title}</p>
                </div>
                <div className="cd-stat-header-right">
                    {period && <PeriodDropdown value={period} onChange={onPeriodChange} />}
                    {!loading && <span key={pulseKey} className="cd-live-pulse" title="Live" />}
                    <span className="cd-stat-ext-link">
                        <ArrowTopRightOnSquareIcon className="cd-ext-icon" />
                    </span>
                </div>
            </div>
            {loading
                ? <div className="cd-stat-skeleton cd-stat-skeleton--value" />
                : <p className={`cd-stat-value${isEmpty ? ' cd-stat-value--empty' : ''}`}>{displayValue}</p>
            }
            <p className="cd-stat-note">
                {badge !== undefined && badge !== '' && <span className="cd-note-badge">{badge}</span>} {note}
            </p>
        </div>
    );
}

function StatCardDark({ title, value, note, badge, period, onPeriodChange, loading, pulseKey, style, icon: Icon, onClick }) {
    const numericTarget = (!loading && value !== null && value !== undefined && /^\d+$/.test(String(value).trim()))
        ? parseFloat(value) : null;
    const animated = useCountUp(numericTarget, loading);
    const isEmpty = !loading && (value === 0 || value === '0' || value === '' || value == null);
    const displayValue = loading ? null
        : numericTarget !== null ? animated.toLocaleString()
            : isEmpty ? '—'
                : value;

    return (
        <div className="cd-stat-card cd-stat-card-dark cd-stat-card--animated" style={{ ...style, cursor: onClick ? 'pointer' : 'default' }} onClick={onClick}>
            <div className="cd-stat-card-header">
                <div className="cd-stat-title-row">
                    {Icon && (
                        <div className="cd-stat-icon-wrap cd-stat-icon-wrap--dark">
                            <Icon className="cd-stat-icon" style={{ color: '#CAF301' }} />
                        </div>
                    )}
                    <p className="cd-stat-title">{title}</p>
                </div>
                <div className="cd-stat-header-right">
                    {period && <PeriodDropdown value={period} onChange={onPeriodChange} />}
                    {!loading && <span key={pulseKey} className="cd-live-pulse cd-live-pulse--lime" title="Live" />}
                    <span className="cd-stat-ext-link">
                        <ArrowTopRightOnSquareIcon className="cd-ext-icon" />
                    </span>
                </div>
            </div>
            {loading
                ? <div className="cd-stat-skeleton cd-stat-skeleton--value" />
                : <p className={`cd-stat-value${isEmpty ? ' cd-stat-value--empty' : ''}`}>{displayValue}</p>
            }
            <p className="cd-stat-note">
                {badge !== undefined && badge !== '' && <span className="cd-note-badge cd-note-badge-lime">{badge}</span>} {note}
            </p>
        </div>
    );
}

/* ═══════════════════════════════════════
   CALENDAR VIEW
═══════════════════════════════════════ */
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
];

function CalendarView() {
    const today = new Date();
    const [viewDate, setViewDate] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
    const [selectedDate, setSelectedDate] = useState(today);
    const [tasksByDate, setTasksByDate] = useState({});
    const [taskTitle, setTaskTitle] = useState("");
    const [taskTime, setTaskTime] = useState("");
    const [daySheetOpen, setDaySheetOpen] = useState(false);
    const [addingTask, setAddingTask] = useState(false);
    const [editingTask, setEditingTask] = useState(null);

    // eslint-disable-next-line no-unused-vars
    const storageKey = "natiq_calendar_tasks";

    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const prevMonth = () => setViewDate(new Date(year, month - 1, 1));
    const nextMonth = () => setViewDate(new Date(year, month + 1, 1));
    const goToToday = () => {
        setViewDate(new Date(today.getFullYear(), today.getMonth(), 1));
        setSelectedDate(today);
    };

    // Build calendar grid (6 rows × 7 cols)
    const cells = [];
    // Previous month trailing days
    for (let i = firstDay - 1; i >= 0; i--) {
        cells.push({ day: daysInPrevMonth - i, outside: true, prev: true });
    }
    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
        cells.push({ day: d, outside: false });
    }
    // Next month leading days
    const remaining = 42 - cells.length;
    for (let d = 1; d <= remaining; d++) {
        cells.push({ day: d, outside: true, next: true });
    }

    const isToday = (day) =>
        !day.outside && day.day === today.getDate() && month === today.getMonth() && year === today.getFullYear();
    const isSelected = (day) =>
        !day.outside && day.day === selectedDate.getDate() && month === selectedDate.getMonth() && year === selectedDate.getFullYear();

    const toDateKey = (dateObj) => {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, "0");
        const d = String(dateObj.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
    };

    useEffect(() => {
        const fetchAllTasks = async () => {
            try {
                const tasks = await agentApi.getTasks();
                const grouped = tasks.reduce((acc, task) => {
                    const key = task.date;
                    if (!acc[key]) acc[key] = [];
                    acc[key].push({
                        id: task._id || task.id,
                        title: task.title,
                        time: task.time,
                        done: task.done
                    });
                    return acc;
                }, {});
                setTasksByDate(grouped);
            } catch (err) {
                console.error("Failed to load calendar tasks:", err);
            }
        };
        fetchAllTasks();
    }, []);

    const selectedKey = toDateKey(selectedDate);
    const selectedTasks = tasksByDate[selectedKey] || [];

    const closeDaySheet = useCallback(() => {
        setDaySheetOpen(false);
        setAddingTask(false);
        setEditingTask(null);
        setTaskTitle("");
        setTaskTime("");
    }, []);


    useEffect(() => {
        if (!daySheetOpen) return;
        const onKey = (e) => {
            if (e.key === "Escape") closeDaySheet();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [daySheetOpen, closeDaySheet]);

    const getTaskCountForDay = (day) => {
        if (day.outside) return 0;
        const key = toDateKey(new Date(year, month, day.day));
        return (tasksByDate[key] || []).length;
    };

    const addTask = async () => {
        const cleanTitle = taskTitle.trim();
        if (!cleanTitle) return;
        try {
            const newTaskData = {
                title: cleanTitle,
                date: selectedKey,
                time: taskTime || null
            };
            const task = await agentApi.createTask(newTaskData);

            setTasksByDate((prev) => ({
                ...prev,
                [selectedKey]: [...(prev[selectedKey] || []), {
                    id: task._id || task.id,
                    title: task.title,
                    time: task.time,
                    done: task.done
                }],
            }));
            setTaskTitle("");
            setTaskTime("");
            setAddingTask(false);
        } catch (err) {
            console.error("Failed to add task:", err);
        }
    };

    const toggleTaskDone = async (taskId) => {
        const task = selectedTasks.find(t => t.id === taskId);
        if (!task) return;

        try {
            await agentApi.updateTask(taskId, { done: !task.done });
            setTasksByDate((prev) => ({
                ...prev,
                [selectedKey]: (prev[selectedKey] || []).map((t) =>
                    t.id === taskId ? { ...t, done: !t.done } : t
                ),
            }));
        } catch (err) {
            console.error("Failed to toggle task:", err);
        }
    };

    const updateTask = async () => {
        if (!editingTask) return;
        const cleanTitle = taskTitle.trim();
        if (!cleanTitle) return;

        try {
            const updatedTaskData = {
                title: cleanTitle,
                time: taskTime || null
            };
            const task = await agentApi.updateTask(editingTask.id, updatedTaskData);

            setTasksByDate((prev) => ({
                ...prev,
                [selectedKey]: (prev[selectedKey] || []).map((t) =>
                    t.id === editingTask.id ? {
                        ...t,
                        title: task.title,
                        time: task.time
                    } : t
                ),
            }));
            setTaskTitle("");
            setTaskTime("");
            setEditingTask(null);
            setAddingTask(false);
        } catch (err) {
            console.error("Failed to update task:", err);
        }
    };

    const deleteTask = async (taskId) => {
        try {
            await agentApi.deleteTask(taskId);
            setTasksByDate((prev) => ({
                ...prev,
                [selectedKey]: (prev[selectedKey] || []).filter((task) => task.id !== taskId),
            }));
        } catch (err) {
            console.error("Failed to delete task:", err);
        }
    };

    return (
        <div className="cd-calendar-layout">
            <div className="cd-page-heading cd-calendar-heading">
                <h1>Calendar</h1>
                <p>Track your schedule and upcoming tasks with Natiq.</p>
            </div>

            <div className="cd-calendar-card">
                <div className="cd-calendar-workspace">
                    <div className="cd-calendar-main">
                        <div className="cd-calendar-header">
                            <div className="cd-calendar-nav">
                                <button className="cd-cal-nav-btn" onClick={prevMonth}>
                                    <ChevronLeftIcon className="cd-cal-nav-icon" />
                                </button>
                                <h2 className="cd-cal-month-title">{MONTH_NAMES[month]} {year}</h2>
                                <button className="cd-cal-nav-btn" onClick={nextMonth}>
                                    <ChevronRightIcon className="cd-cal-nav-icon" />
                                </button>
                            </div>
                            <button className="cd-cal-today-btn" onClick={goToToday}>Today</button>
                        </div>

                        <div className="cd-calendar-grid cd-calendar-weekdays">
                            {WEEKDAYS.map((w) => (
                                <div key={w} className="cd-cal-weekday">{w}</div>
                            ))}
                        </div>

                        <div className="cd-calendar-grid cd-calendar-days">
                            {cells.map((cell, idx) => {
                                const taskCount = getTaskCountForDay(cell);
                                return (
                                    <div
                                        key={idx}
                                        className={`cd-cal-day${cell.outside ? " cd-cal-day-outside" : ""}${isToday(cell) ? " cd-cal-day-today" : ""}${isSelected(cell) && daySheetOpen ? " cd-cal-day-selected" : ""}`}
                                        onClick={() => {
                                            if (cell.outside) return;
                                            const d = new Date(year, month, cell.day);
                                            setSelectedDate(d);
                                            setDaySheetOpen(true);
                                            setAddingTask(false);
                                            setEditingTask(null);
                                            setTaskTitle("");
                                            setTaskTime("");
                                        }}

                                    >
                                        <span className="cd-cal-day-number">{cell.day}</span>
                                        {!cell.outside && taskCount > 0 && (
                                            <span className="cd-cal-task-pill">{taskCount}</span>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        <p className="cd-cal-hint">Click a day to view tasks and add new ones.</p>
                    </div>
                </div>
            </div>

            {daySheetOpen && (
                <>
                    <button
                        type="button"
                        className="cd-cal-day-sheet-backdrop"
                        aria-label="Close"
                        onClick={closeDaySheet}
                    />
                    <div
                        className="cd-cal-day-sheet"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="cd-cal-day-sheet-title"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="cd-cal-day-sheet-head">
                            <div>
                                <h2 id="cd-cal-day-sheet-title">
                                    {selectedDate.toLocaleDateString("en-US", {
                                        weekday: "long",
                                        year: "numeric",
                                        month: "long",
                                        day: "numeric",
                                    })}
                                </h2>
                                <p className="cd-cal-day-sheet-meta">
                                    {selectedTasks.length === 0
                                        ? "No tasks scheduled"
                                        : `${selectedTasks.length} task${selectedTasks.length === 1 ? "" : "s"}`}
                                </p>
                            </div>
                            <button
                                type="button"
                                className="cd-cal-day-sheet-close"
                                onClick={closeDaySheet}
                                aria-label="Close"
                            >
                                <XMarkIcon className="cd-cal-day-sheet-close-icon" />
                            </button>
                        </div>

                        <div className="cd-cal-day-sheet-body">
                            <div className="cd-cal-task-list">
                                {selectedTasks.length === 0 && !addingTask ? (
                                    <div className="cd-cal-task-empty cd-cal-task-empty--sheet">
                                        Nothing here yet. Use the button below to add a task.
                                    </div>
                                ) : (
                                    selectedTasks.map((task) => (
                                        <div key={task.id} className={`cd-cal-task-item${task.done ? " cd-cal-task-item-done" : ""}`}>
                                            <button
                                                type="button"
                                                className="cd-cal-task-check"
                                                onClick={() => toggleTaskDone(task.id)}
                                                title="Mark complete"
                                            >
                                                <CheckCircleIcon />
                                            </button>
                                            <div
                                                className="cd-cal-task-info"
                                                onClick={() => {
                                                    setEditingTask(task);
                                                    setTaskTitle(task.title);
                                                    setTaskTime(task.time || "");
                                                    setAddingTask(true);
                                                }}
                                                style={{ cursor: 'pointer' }}
                                            >
                                                <p>{task.title}</p>
                                                <span>{task.time || "No time set"}</span>
                                            </div>
                                            <button
                                                type="button"
                                                className="cd-cal-task-delete"
                                                onClick={() => deleteTask(task.id)}
                                                title="Delete task"
                                            >
                                                <TrashIcon />
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>

                        <div className="cd-cal-day-sheet-foot">
                            {!addingTask ? (
                                <button
                                    type="button"
                                    className="cd-cal-day-sheet-primary"
                                    onClick={() => {
                                        setAddingTask(true);
                                        setEditingTask(null);
                                        setTaskTitle("");
                                        setTaskTime("");
                                    }}
                                >
                                    <PlusIcon className="cd-cal-task-plus" />
                                    Add task
                                </button>
                            ) : (
                                <div className="cd-cal-task-form cd-cal-task-form--sheet">
                                    <p className="cd-cal-task-prompt">
                                        {editingTask ? "Update this task" : "What do you want to add for this day?"}
                                    </p>
                                    <label className="cd-cal-task-field-label" htmlFor="cd-cal-task-title">Task</label>
                                    <input
                                        id="cd-cal-task-title"
                                        type="text"
                                        value={taskTitle}
                                        onChange={(e) => setTaskTitle(e.target.value)}
                                        placeholder="Describe the task…"
                                        autoFocus
                                    />
                                    <label className="cd-cal-task-field-label" htmlFor="cd-cal-task-time">
                                        Time <span className="cd-cal-task-optional">(optional)</span>
                                    </label>
                                    <input
                                        id="cd-cal-task-time"
                                        type="time"
                                        value={taskTime}
                                        onChange={(e) => setTaskTime(e.target.value)}
                                    />
                                    <div className="cd-cal-task-form-row">
                                        <button
                                            type="button"
                                            className="cd-cal-task-secondary"
                                            onClick={() => {
                                                setAddingTask(false);
                                                setEditingTask(null);
                                                setTaskTitle("");
                                                setTaskTime("");
                                            }}
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="button"
                                            className="cd-cal-task-primary"
                                            onClick={editingTask ? updateTask : addTask}
                                        >
                                            {editingTask ? "Update task" : "Save task"}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>

                    </div>
                </>
            )}
        </div>
    );
}

/* ══════════════════════════════════════
   TOAST NOTIFICATION SYSTEM
══════════════════════════════════════ */
function useToast() {
    const [toasts, setToasts] = useState([]);
    const show = useCallback((message, type = 'success') => {
        const id = Date.now() + Math.random();
        setToasts(prev => [...prev, { id, message, type }]);
        setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3500);
    }, []);
    return { show, toasts };
}

/* ═══════════════════════════════════════
   TICKETS VIEW
═══════════════════════════════════════ */
function TicketsView() {
    const [searchParams, setSearchParams] = useSearchParams();
    const filter = searchParams.get("filter") || "Pending";
    const channel = searchParams.get("channel") || "all";

    const setFilter = (val) => {
        const params = { filter: val };
        if (channel !== 'all') params.channel = channel;
        setSearchParams(params);
    };

    const setChannel = (val) => {
        const params = { filter };
        if (val !== 'all') params.channel = val;
        setSearchParams(params);
    };

    const [tickets, setTickets] = useState([]);
    const [selectedTicket, setSelectedTicket] = useState(null);
    const [messages, setMessages] = useState([]);
    const [inputMsg, setInputMsg] = useState("");
    const [refreshTrigger, setRefreshTrigger] = useState(0);
    const messagesEndRef = useRef(null);
    const activeTicketRef = useRef(null);
    const chatInputRef = useRef(null);
    const [loadingTickets, setLoadingTickets] = useState(false);
    const [loadingMessages, setLoadingMessages] = useState(false);
    const [isClaiming, setIsClaiming] = useState(false);
    const [isClosing, setIsClosing] = useState(false);

    const { show: showToast, toasts } = useToast();
    const isClaimingRef = useRef(false);
    const isClosingRef = useRef(false);

    // Auto-focus input when ticket selection changes
    useEffect(() => {
        if (selectedTicket && selectedTicket.status !== 'closed' && chatInputRef.current) {
            // Focus when messages finish loading or ticket is selected
            if (!loadingMessages) {
                setTimeout(() => {
                    chatInputRef.current?.focus();
                }, 100);
            }
        }
    }, [selectedTicket, loadingMessages]);

    useEffect(() => {
        activeTicketRef.current = selectedTicket;
    }, [selectedTicket]);

    const [socketInstance, setSocketInstance] = useState(null);

    useEffect(() => {
        const token = localStorage.getItem('agent_token');
        if (!token) return;

        const socket = io(`${process.env.REACT_APP_SOCKET_URL || ''}/admin`, {
            auth: { token }
        });

        socket.on('ticket:message:new', (payload) => {
            if (activeTicketRef.current && activeTicketRef.current._id === payload.ticketId) {
                if (payload.role !== 'agent') {
                    setMessages(prev => [...prev, payload]);
                }
            }
            setRefreshTrigger(prev => prev + 1);
        });

        socket.on('ticket:new', () => {
            setRefreshTrigger(prev => prev + 1);
        });

        socket.on('ticket:updated', (payload) => {
            const user = getAgentUser();
            if (payload.update === 'bulk_assigned' && String(payload.assignedTo) === String(user?._id)) {
                showToast("A ticket has been assigned to you by a Team Leader!", "info");
            }
            setRefreshTrigger(prev => prev + 1);
        });

        setSocketInstance(socket);

        return () => {
            socket.disconnect();
        };
    }, []);

    useEffect(() => {
        if (socketInstance && selectedTicket) {
            socketInstance.emit('ticket:watch', selectedTicket._id);
            return () => {
                socketInstance.emit('ticket:unwatch', selectedTicket._id);
            };
        }
    }, [socketInstance, selectedTicket]);

    const filters = ["Pending", "Assigned", "Opened", "Closed"];

    const fetchTickets = useCallback(async (silent = false) => {
        if (!silent) setLoadingTickets(true);
        try {
            let queryParams = "";
            const parts = [];
            if (filter === "Pending") parts.push("queue=unassigned");
            else if (filter === "Assigned") parts.push("queue=assigned&status=pending");
            else if (filter === "Opened") parts.push("status=opened");
            else if (filter === "Closed") parts.push("status=closed");

            if (channel !== 'all') parts.push(`channel=${channel}`);

            if (parts.length > 0) queryParams = "?" + parts.join("&");

            const data = await agentApi.getTickets(queryParams);
            const returnedTickets = data.tickets || [];
            setTickets(returnedTickets);
        } catch (error) {
            console.error("Fetch tickets error:", error);
        } finally {
            if (!silent) setLoadingTickets(false);
        }
    }, [filter, channel]);

    const fetchMessages = useCallback(async (ticketId) => {
        setLoadingMessages(true);
        try {
            const data = await agentApi.getTicketMessages(ticketId);
            setMessages(data.messages || []);
        } catch (error) {
            console.error("Fetch messages error:", error);
        } finally {
            setLoadingMessages(false);
        }
    }, []);

    useEffect(() => {
        fetchTickets();
    }, [filter, channel, fetchTickets]);

    // Use a separate effect for refresh triggered by sockets (debounced)
    useEffect(() => {
        if (refreshTrigger > 0) {
            const timer = setTimeout(() => {
                fetchTickets(true); // silent refresh for sockets
            }, 500);
            return () => clearTimeout(timer);
        }
    }, [refreshTrigger, fetchTickets]);

    useEffect(() => {
        if (selectedTicket) {
            fetchMessages(selectedTicket._id);
        }
    }, [selectedTicket, fetchMessages]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    const handleSend = async () => {
        if (!inputMsg.trim() || !selectedTicket) return;
        try {
            // Optimistic update
            const newMsg = { id: Date.now(), role: 'agent', content: inputMsg };
            setMessages(prev => [...prev, newMsg]);
            const msgToSend = inputMsg;
            setInputMsg("");

            await agentApi.replyToTicket(selectedTicket._id, msgToSend);
        } catch (error) {
            console.error("Failed to send message:", error);
        }
    };

    const handleClaim = async () => {
        if (!selectedTicket || isClaimingRef.current) return;
        isClaimingRef.current = true;
        setIsClaiming(true);
        try {
            await agentApi.claimTicket(selectedTicket._id);
            showToast('Ticket claimed successfully!', 'success');
            // Update the local status immediately so the UI doesn't clear it
            setSelectedTicket(prev => ({ ...prev, status: 'opened' }));
            setFilter("Opened");
        } catch (error) {
            console.error("Claim failed:", error);
            showToast('Failed to claim ticket.', 'error');
        } finally {
            isClaimingRef.current = false;
            setIsClaiming(false);
        }
    };

    const handleClose = async () => {
        if (!selectedTicket || isClosingRef.current) return;
        isClosingRef.current = true;
        setIsClosing(true);
        try {
            await agentApi.closeTicket(selectedTicket._id);
            showToast('Ticket closed successfully!', 'success');
            setSelectedTicket(prev => ({ ...prev, status: 'closed' }));
            setFilter("Closed");
        } catch (error) {
            console.error("Close failed:", error);
            showToast('Failed to close ticket.', 'error');
        } finally {
            isClosingRef.current = false;
            setIsClosing(false);
        }
    };

    // Helper: format relative time
    const formatRelativeTime = (dateStr) => {
        if (!dateStr) return '';
        const d = new Date(dateStr);
        const now = new Date();
        const diffMs = now - d;
        const diffMins = Math.floor(diffMs / 60000);
        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins}m ago`;
        const diffHrs = Math.floor(diffMins / 60);
        if (diffHrs < 24) return `${diffHrs}h ago`;
        const diffDays = Math.floor(diffHrs / 24);
        return `${diffDays}d ago`;
    };

    const priorityIcon = (p) => {
        const level = (p || 'normal').toLowerCase();
        if (level === 'urgent' || level === 'high') return 'cd-priority-high';
        if (level === 'low') return 'cd-priority-low';
        return 'cd-priority-normal';
    };

    return (
        <div className="cd-wa-layout">
            <div className="cd-toast-container">
                {toasts.map(t => (
                    <div key={t.id} className={`cd-toast cd-toast-${t.type}`}>
                        <span className="cd-toast-icon">
                            {t.type === 'success' ? '✓' : t.type === 'error' ? '✕' : 'ℹ'}
                        </span>
                        {t.message}
                    </div>
                ))}
            </div>
            <div className="cd-wa-rail">
                <button
                    className={`cd-wa-rail-btn ${channel === 'all' ? 'cd-wa-rail-active' : ''}`}
                    onClick={() => setChannel('all')}
                    title="All Channels"
                >
                    <span className="cd-wa-rail-all-text">All</span>
                </button>
                {CHANNELS_LIST.map(ch => (
                    <button
                        key={ch}
                        className={`cd-wa-rail-btn ${channel === ch ? 'cd-wa-rail-active' : ''}`}
                        onClick={() => setChannel(ch)}
                        title={ch}
                    >
                        <ChannelIcon channel={ch} className="cd-wa-rail-icon" />
                    </button>
                ))}
            </div>

            {/* ── 2. Middle Sidebar (Chats) ── */}
            <div className="cd-wa-sidebar">
                <div className="cd-wa-sidebar-header">
                    <h2>Chats</h2>
                </div>

                <div className="cd-wa-search-wrap">
                    <div className="cd-wa-search-box">
                        <MagnifyingGlassIcon className="cd-wa-search-icon" />
                        <input
                            type="text"
                            placeholder="Search or start a new chat"
                            className="cd-wa-search-input"
                        />
                    </div>
                </div>

                <div className="cd-wa-pills-row">
                    {filters.map((f) => (
                        <button
                            key={f}
                            className={`cd-wa-pill ${filter === f ? "cd-wa-pill-active" : ""}`}
                            onClick={() => setFilter(f)}
                        >
                            {f}
                        </button>
                    ))}
                </div>

                <div className="cd-wa-list">
                    {loadingTickets ? (
                        <div className="cd-tkt-loading">
                            <div className="cd-spinner-small" />
                            <span>Syncing conversations...</span>
                        </div>
                    ) : (
                        <>
                            {tickets.map((t) => (
                                <TicketCard
                                    key={t._id}
                                    ticket={t}
                                    isActive={selectedTicket?._id === t._id}
                                    onClick={() => setSelectedTicket(t)}
                                    formatRelativeTime={formatRelativeTime}
                                    priorityIcon={priorityIcon}
                                />
                            ))}
                            {tickets.length === 0 && (
                                <div className="cd-tkt-empty-modern">
                                    <div className="cd-empty-icon-glow">
                                        <ClipboardDocumentListIcon className="cd-tkt-empty-icon-m" />
                                    </div>
                                    <p className="cd-tkt-empty-text-m">No chats found</p>
                                    <p className="cd-tkt-empty-sub-m">Try changing your filters.</p>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* ── 3. Right Main Area (chat view) ── */}
            <div className="cd-wa-chat-area">
                {!selectedTicket ? (
                    <div className="cd-chat-placeholder">
                        <div className="cd-placeholder-icon-wrap">
                            <ChatBubbleLeftRightIcon className="cd-placeholder-icon" />
                        </div>
                        <h3 className="cd-placeholder-title">Your Conversations</h3>
                        <p className="cd-placeholder-text">Select a ticket from the list on the left to start messaging or view history.</p>
                    </div>
                ) : (
                    <>
                        {/* Chat header */}
                        <div className="cd-chat-header">
                            <div className="cd-chat-header-left">
                                <div className={`cd-chat-avatar cd-chat-avatar-active`}>
                                    {selectedTicket.userId?.name?.substring(0, 2).toUpperCase() || 'CU'}
                                </div>
                                <div className="cd-chat-user-info">
                                    <div className="cd-chat-name-row">
                                        <span className="cd-chat-name">{selectedTicket.userId?.name || 'Customer'}</span>
                                        {selectedTicket?.channel && <ChannelIcon channel={selectedTicket.channel} className="cd-chat-channel-badge" />}
                                    </div>
                                    <div className="cd-chat-meta-row">
                                        <span className={`cd-chat-status-pill cd-chat-status-${selectedTicket.status?.replace('_', '-')}`}>
                                            {selectedTicket.status?.replace('_', ' ')}
                                        </span>
                                        <span className="cd-chat-ticket-num">#{selectedTicket.ticketNumber}</span>
                                    </div>
                                </div>
                            </div>
                            <div className="cd-chat-header-actions">
                                {selectedTicket.status === 'pending' && (
                                    <button className="cd-chat-action-btn cd-chat-claim-btn" onClick={handleClaim} disabled={isClaiming} style={{ opacity: isClaiming ? 0.7 : 1 }}>
                                        <PlusIcon className="cd-chat-btn-icon" />
                                        Claim
                                    </button>
                                )}
                                {selectedTicket.status === 'opened' && (
                                    <button className="cd-chat-action-btn cd-chat-close-btn" onClick={handleClose} disabled={isClosing} style={{ opacity: isClosing ? 0.7 : 1 }}>
                                        Close Ticket
                                    </button>
                                )}
                                <button className="cd-chat-more-btn">
                                    <EllipsisHorizontalIcon className="cd-chat-more-icon" />
                                </button>
                            </div>
                        </div>

                        {/* Messages */}
                        <div className="cd-chat-messages">
                            {loadingMessages ? (
                                <div className="cd-chat-loading">
                                    <div className="cd-spinner" />
                                    <span>Retrieving messages...</span>
                                </div>
                            ) : (
                                <>
                                    {messages.length === 0 && (
                                        <div className="cd-chat-empty-state">
                                            <EnvelopeIcon className="cd-chat-empty-icon" />
                                            <p>No messages yet</p>
                                        </div>
                                    )}
                                    {messages.map((msg, idx) => (
                                        <MessageItem
                                            key={idx}
                                            msg={msg}
                                            idx={idx}
                                            selectedTicket={selectedTicket}
                                        />
                                    ))}
                                </>
                            )}
                            <div ref={messagesEndRef} />
                        </div>

                        {/* Input bar or Closed status */}
                        {selectedTicket.status === 'closed' ? (
                            <div className="cd-chat-closed-notice">
                                <div className="cd-closed-icon-wrap">
                                    <NoSymbolIcon className="cd-closed-icon" />
                                </div>
                                <p className="cd-closed-text">Sending or receiving messages in this ticket is not allowed</p>
                            </div>
                        ) : (
                            <div className="cd-chat-input-bar">
                                <button className="cd-chat-attach-btn">
                                    <PlusIcon className="cd-chat-attach-icon" />
                                </button>
                                <div className="cd-chat-input-wrap">
                                    <input
                                        ref={chatInputRef}
                                        className="cd-chat-input"
                                        type="text"
                                        placeholder={selectedTicket.status === 'opened' || (filter === "Assigned" && selectedTicket.status === 'opened') ? "Type your message..." : "Claim this ticket to reply..."}
                                        value={inputMsg}
                                        onChange={(e) => setInputMsg(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                                        disabled={selectedTicket.status !== 'opened' && (filter !== "Assigned" || selectedTicket.status !== 'opened')}
                                    />
                                    <button className="cd-chat-mic-btn">
                                        <MicrophoneIcon className="cd-chat-mic-icon" />
                                    </button>
                                </div>
                                <button
                                    className={`cd-chat-send-btn ${inputMsg.trim() ? 'cd-chat-send-active' : ''}`}
                                    onClick={handleSend}
                                    disabled={!inputMsg.trim() || (selectedTicket.status !== 'opened' && (filter !== "Assigned" || selectedTicket.status !== 'opened'))}
                                >
                                    <PaperAirplaneIcon className="cd-chat-send-icon" />
                                </button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}

/* ═══════════════════════════════════════
   SUB-COMPONENTS (Memoized for Performance)
═══════════════════════════════════════ */

const TicketCard = memo(({ ticket, isActive, onClick, formatRelativeTime, priorityIcon }) => {
    const initials = ticket?.userId?.name?.substring(0, 2).toUpperCase() || 'CU';
    const pClass = priorityIcon(ticket?.priority);

    return (
        <div
            className={`cd-tkt-card${isActive ? " cd-tkt-card-active" : ""}`}
            onClick={onClick}
        >
            <div className="cd-tkt-card-top">
                <div className="cd-tkt-card-left">
                    <div className="cd-tkt-avatar-wrap">
                        <div className={`cd-tkt-avatar ${isActive ? 'cd-tkt-avatar-active' : ''}`}>{initials}</div>
                        {ticket.channel && <ChannelIcon channel={ticket.channel} className="cd-tkt-card-chan-icon" />}
                    </div>
                    <div className="cd-tkt-info">
                        <span className="cd-tkt-name">{ticket?.userId?.name || 'Customer'}</span>
                        <span className="cd-tkt-preview-line">
                            <HashtagIcon className="cd-tkt-hash-icon" />
                            <span style={{ color: '#64748b', fontWeight: 600, marginLeft: 4, marginRight: 6 }}>{ticket?.ticketNumber}</span>
                            <span className={`cd-tkt-priority-dot ${pClass}`} />
                            <span className="cd-tkt-priority-text">{ticket?.priority || 'normal'}</span>
                        </span>
                    </div>
                </div>
                <div className="cd-tkt-card-right">
                    <span className="cd-tkt-time-ago">
                        <ClockIcon className="cd-tkt-clock-icon" />
                        {formatRelativeTime(ticket?.createdAt)}
                    </span>
                    {ticket?.channel && <ChannelIcon channel={ticket.channel} className="cd-tkt-channel-chip" />}
                </div>
            </div>
            {isActive && <div className="cd-tkt-card-indicator" />}
        </div>
    );
});

const CallQueueCard = memo(({ call, isActive, onClick, formatRelativeTime }) => {
    const initials = (call.customerName || "CU").substring(0, 2).toUpperCase();
    const ts = call.startedAt || call.createdAt;

    return (
        <div
            className={`cd-tkt-card${isActive ? " cd-tkt-card-active" : ""}`}
            onClick={onClick}
        >
            <div className="cd-tkt-card-top">
                <div className="cd-tkt-card-left">
                    <div className="cd-tkt-avatar-wrap">
                        <div className={`cd-tkt-avatar ${isActive ? "cd-tkt-avatar-active" : ""}`}>{initials}</div>
                    </div>
                    <div className="cd-tkt-info">
                        <span className="cd-tkt-name">{call.customerName || "Customer"}</span>
                        <span className="cd-tkt-preview-line">
                            <PhoneIcon className="cd-tkt-hash-icon" />
                            Incoming call
                        </span>
                    </div>
                </div>
                <div className="cd-tkt-card-right">
                    <span className="cd-tkt-time-ago">
                        <ClockIcon className="cd-tkt-clock-icon" />
                        {formatRelativeTime(ts)}
                    </span>
                </div>
            </div>
            {isActive && <div className="cd-tkt-card-indicator" />}
        </div>
    );
});

const MessageItem = memo(({ msg, idx, selectedTicket }) => {
    let source = 'customer';
    if (msg.role === 'agent') source = 'agent';
    if (msg.role === 'assistant' || msg.role === 'system') source = 'assistant';

    const showTime = msg.createdAt || msg.timestamp;

    return (
        <div className={`cd-msg-row cd-msg-${source}`}>
            {source !== 'agent' && (
                <div className="cd-msg-avatar-sm">
                    {source === 'assistant' ? 'AI' : (selectedTicket?.userId?.name?.substring(0, 2).toUpperCase() || 'CU')}
                </div>
            )}
            <div className="cd-msg-content-wrap">
                <div className={`cd-msg-bubble cd-bubble-${source}`} dir="auto">
                    {msg.content}
                </div>
                {showTime && (
                    <span className={`cd-msg-time cd-msg-time-${source}`}>
                        {new Date(showTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                )}
            </div>
        </div>
    );
});

function formatCallDuration(totalSec) {
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Maps agent microphone frequency energy to bar heights (0–1 per band). */
function useMicLevelBands(mediaStream, bandCount) {
    const [levels, setLevels] = useState(null);
    const smoothRef = useRef([]);

    useEffect(() => {
        if (!mediaStream) {
            smoothRef.current = [];
            setLevels(null);
            return undefined;
        }
        if (!mediaStream.getAudioTracks().length) {
            setLevels(null);
            return undefined;
        }

        let audioCtx;
        let source;
        let analyser;
        let rafId;
        let cancelled = false;

        try {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            source = audioCtx.createMediaStreamSource(mediaStream);
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 512;
            analyser.smoothingTimeConstant = 0.72;
            source.connect(analyser);
        } catch (e) {
            console.warn("[Mic viz] setup failed:", e);
            setLevels(null);
            return undefined;
        }

        if (smoothRef.current.length !== bandCount) {
            smoothRef.current = Array.from({ length: bandCount }, () => 0.06);
        }

        const freqData = new Uint8Array(analyser.frequencyBinCount);
        const timeData = new Uint8Array(analyser.fftSize);
        /* First FFT bins = DC / rumble; on mic they often read “full” even in silence — skip them. */
        const skipLowBins = 20;

        const tick = () => {
            if (cancelled || !analyser) return;
            if (audioCtx.state === "suspended") {
                audioCtx.resume().catch(() => { });
            }
            analyser.getByteTimeDomainData(timeData);
            let sumSq = 0;
            for (let i = 0; i < timeData.length; i++) {
                const x = (timeData[i] - 128) / 128;
                sumSq += x * x;
            }
            const rms = Math.sqrt(sumSq / timeData.length);
            const micOpen = mediaStream.getAudioTracks().some((t) => t.readyState === "live" && t.enabled);
            /* How much real signal is on the mic (time domain). Kills false “full bars” when quiet. */
            const speechGain = !micOpen
                ? 0
                : Math.min(1, Math.max(0, (rms - 0.012) / 0.055));

            analyser.getByteFrequencyData(freqData);
            const maxBin = Math.min(freqData.length - 1, Math.floor(freqData.length * 0.92));
            const span = Math.max(bandCount * 2, maxBin - skipLowBins);

            const next = [];
            for (let i = 0; i < bandCount; i++) {
                const startBin = Math.min(maxBin, skipLowBins + Math.floor((i / bandCount) * span));
                const endBin = Math.min(
                    maxBin,
                    Math.max(startBin, skipLowBins + Math.floor(((i + 1) / bandCount) * span))
                );
                let peak = 0;
                for (let j = startBin; j <= endBin; j++) {
                    peak = Math.max(peak, freqData[j] / 255);
                }
                let boosted = Math.min(1, peak * 2.05);
                boosted *= 0.1 + 0.9 * speechGain;
                const prev = smoothRef.current[i] ?? 0.06;
                const smooth = prev * 0.62 + boosted * 0.38;
                smoothRef.current[i] = smooth;
                const v = micOpen ? smooth : Math.min(smooth * 0.12, 0.07);
                next.push(v);
            }
            setLevels(next);
            rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);

        return () => {
            cancelled = true;
            if (rafId) cancelAnimationFrame(rafId);
            try {
                source?.disconnect();
                analyser?.disconnect();
            } catch (_) {
                /* noop */
            }
            if (audioCtx) {
                audioCtx.close().catch(() => { });
            }
        };
    }, [mediaStream, bandCount]);

    return levels;
}

/** Smoothed 0–1 envelope from remote (customer) audio — drives avatar rings. */
function useRemoteAudioEnvelope(mediaStream) {
    const [level, setLevel] = useState(0);
    const smoothRef = useRef(0);

    useEffect(() => {
        if (!mediaStream || !mediaStream.getAudioTracks().length) {
            smoothRef.current = 0;
            setLevel(0);
            return undefined;
        }

        let audioCtx;
        let source;
        let analyser;
        let rafId;
        let cancelled = false;

        try {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            source = audioCtx.createMediaStreamSource(mediaStream);
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 1024;
            analyser.smoothingTimeConstant = 0.78;
            source.connect(analyser);
        } catch (e) {
            console.warn("[Remote audio viz] setup failed:", e);
            return undefined;
        }

        const buf = new Uint8Array(analyser.fftSize);

        const tick = () => {
            if (cancelled || !analyser) return;
            if (audioCtx.state === "suspended") {
                audioCtx.resume().catch(() => { });
            }
            analyser.getByteTimeDomainData(buf);
            let sumSq = 0;
            for (let i = 0; i < buf.length; i++) {
                const x = (buf[i] - 128) / 128;
                sumSq += x * x;
            }
            const rms = Math.sqrt(sumSq / buf.length);
            const inst = Math.min(1, rms * 5.5);
            smoothRef.current = smoothRef.current * 0.74 + inst * 0.26;
            setLevel(smoothRef.current);
            rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);

        return () => {
            cancelled = true;
            if (rafId) cancelAnimationFrame(rafId);
            try {
                source?.disconnect();
                analyser?.disconnect();
            } catch (_) {
                /* noop */
            }
            if (audioCtx) {
                audioCtx.close().catch(() => { });
            }
        };
    }, [mediaStream]);

    return level;
}

function CallWaveBars({ count = 9, levels = null }) {
    const live = Array.isArray(levels) && levels.length >= count;
    return (
        <div className="cd-call-session-wave" aria-hidden>
            {Array.from({ length: count }, (_, i) => {
                const lv = live ? Math.max(0, Math.min(1, levels[i])) : 0;
                return (
                    <span
                        key={i}
                        className={`cd-call-session-wave-bar${live ? " cd-call-session-wave-bar-live" : ""}`}
                        style={
                            live
                                ? {
                                    height: `${6 + lv * 54}px`,
                                    opacity: 0.4 + lv * 0.6,
                                    animation: "none",
                                }
                                : { animationDelay: `${i * 0.07}s` }
                        }
                    />
                );
            })}
        </div>
    );
}

function CallSessionLive({ activeCall, callMuted, micStream, customerAudioStream, onHangup, onToggleMute }) {
    const [elapsed, setElapsed] = useState(0);
    const bandLevels = useMicLevelBands(micStream, 9);
    const remoteEnvelope = useRemoteAudioEnvelope(customerAudioStream);
    const ringsFollowCustomer = !!customerAudioStream;

    useEffect(() => {
        if (!activeCall?.answeredAt) return undefined;
        const start = new Date(activeCall.answeredAt).getTime();
        const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000)));
        tick();
        const id = setInterval(tick, 1000);
        return () => clearInterval(id);
    }, [activeCall?.callId, activeCall?.answeredAt]);

    const name = activeCall.customerName || "Customer";
    const initials = name.substring(0, 2).toUpperCase();

    return (
        <div className="cd-call-session cd-call-session-live">
            <div className="cd-call-session-bg" aria-hidden />
            <div className="cd-call-session-vignette" aria-hidden />
            <div className="cd-call-session-inner">
                <p className="cd-call-session-kicker">On air</p>
                <div className="cd-call-session-avatar-stage">
                    <span
                        className={`cd-call-session-ring cd-call-session-ring-1${ringsFollowCustomer ? " cd-call-session-ring-live" : ""}`}
                        style={
                            ringsFollowCustomer
                                ? {
                                    transform: `translate(-50%, -50%) scale(${0.88 + remoteEnvelope * 0.2})`,
                                    opacity: 0.22 + remoteEnvelope * 0.68,
                                }
                                : undefined
                        }
                    />
                    <span
                        className={`cd-call-session-ring cd-call-session-ring-2${ringsFollowCustomer ? " cd-call-session-ring-live" : ""}`}
                        style={
                            ringsFollowCustomer
                                ? {
                                    transform: `translate(-50%, -50%) scale(${0.88 + remoteEnvelope * 0.28})`,
                                    opacity: 0.12 + remoteEnvelope * 0.58,
                                }
                                : undefined
                        }
                    />
                    <div className="cd-call-session-avatar">{initials}</div>
                </div>
                <h2 className="cd-call-session-title">{name}</h2>
                <p className="cd-call-session-sub">Voice session · you are connected</p>
                <CallWaveBars levels={bandLevels} />
                <p className="cd-call-session-timer">{formatCallDuration(elapsed)}</p>
                <div className="cd-call-session-dock">
                    <div className="cd-call-session-dock-item">
                        <button
                            type="button"
                            className={`cd-call-session-round cd-call-session-round-mic${callMuted ? " is-muted" : ""}`}
                            onClick={onToggleMute}
                            title={callMuted ? "Unmute microphone" : "Mute microphone"}
                        >
                            <MicrophoneIcon className="cd-call-session-round-icon" />
                        </button>
                        <span className="cd-call-session-dock-label">{callMuted ? "Muted" : "Mic"}</span>
                    </div>
                    <div className="cd-call-session-dock-item">
                        <button
                            type="button"
                            className="cd-call-session-round cd-call-session-round-end"
                            onClick={onHangup}
                            title="End call"
                        >
                            <PhoneXMarkIcon className="cd-call-session-round-icon" />
                        </button>
                        <span className="cd-call-session-dock-label">End</span>
                    </div>
                </div>
            </div>
        </div>
    );
}

function CallSessionRinging({ call, onAccept }) {
    const name = call.customerName || "Customer";
    const initials = name.substring(0, 2).toUpperCase();

    return (
        <div className="cd-call-session cd-call-session-ringing">
            <div className="cd-call-session-bg cd-call-session-bg-ringing" aria-hidden />
            <div className="cd-call-session-vignette" aria-hidden />
            <div className="cd-call-session-inner">
                <p className="cd-call-session-kicker cd-call-session-kicker-amber">Incoming</p>
                <div className="cd-call-session-avatar-stage">
                    <span className="cd-call-session-ring cd-call-session-ring-1 cd-call-session-ring-amber" />
                    <span className="cd-call-session-ring cd-call-session-ring-2 cd-call-session-ring-amber" />
                    <div className="cd-call-session-avatar cd-call-session-avatar-amber">{initials}</div>
                </div>
                <h2 className="cd-call-session-title">{name}</h2>
                <p className="cd-call-session-sub">Waiting on you — pick up</p>
                <CallWaveBars count={7} />
                <div className="cd-call-session-dock cd-call-session-dock-wide">
                    <button type="button" className="cd-call-btn cd-call-answer" onClick={onAccept} title="Accept">
                        <PhoneIcon style={{ width: 28, height: 28 }} />
                    </button>
                </div>
            </div>
        </div>
    );
}

/* ═══════════════════════════════════════
   CALLS VIEW
═══════════════════════════════════════ */
function CallsView({
    availableCalls = [],
    activeCall,
    callMuted,
    agentMicStream,
    customerAudioStream,
    onAcceptCall,
    onHangup,
    onToggleMute,
}) {
    const [selectedCallId, setSelectedCallId] = useState(null);

    const sortedCalls = useMemo(
        () =>
            [...availableCalls].sort(
                (a, b) =>
                    new Date(a.startedAt || a.createdAt || Date.now()) - new Date(b.startedAt || b.createdAt || Date.now())
            ),
        [availableCalls]
    );

    const selectedQueueCall = useMemo(
        () => sortedCalls.find((c) => c.callId === selectedCallId) || null,
        [sortedCalls, selectedCallId]
    );

    useEffect(() => {
        if (activeCall) setSelectedCallId(null);
    }, [activeCall]);

    useEffect(() => {
        if (selectedCallId && !sortedCalls.some((c) => c.callId === selectedCallId)) {
            setSelectedCallId(null);
        }
    }, [selectedCallId, sortedCalls]);

    const formatRelativeTime = (dateStr) => {
        if (!dateStr) return "";
        const d = new Date(dateStr);
        const now = new Date();
        const diffMs = now - d;
        const diffMins = Math.floor(diffMs / 60000);
        if (diffMins < 1) return "Just now";
        if (diffMins < 60) return `${diffMins}m ago`;
        const diffHrs = Math.floor(diffMins / 60);
        if (diffHrs < 24) return `${diffHrs}h ago`;
        const diffDays = Math.floor(diffHrs / 24);
        return `${diffDays}d ago`;
    };

    const handleAcceptSelected = () => {
        if (!selectedQueueCall) return;
        onAcceptCall(selectedQueueCall.callId);
    };

    return (
        <div className="cd-wa-layout">
            <div className="cd-wa-sidebar cd-wa-sidebar-calls">
                <div className="cd-wa-sidebar-header">
                    <h2>Calls</h2>
                </div>

                <div className="cd-wa-list">
                    {sortedCalls.length === 0 ? (
                        <div className="cd-tkt-empty-modern">
                            <div className="cd-empty-icon-glow">
                                <PhoneIcon className="cd-tkt-empty-icon-m" />
                            </div>
                            <p className="cd-tkt-empty-text-m">No calls in queue</p>
                            <p className="cd-tkt-empty-sub-m">New calls appear here when someone rings.</p>
                        </div>
                    ) : (
                        sortedCalls.map((call) => (
                            <CallQueueCard
                                key={call.callId}
                                call={call}
                                isActive={selectedCallId === call.callId}
                                formatRelativeTime={formatRelativeTime}
                                onClick={() => setSelectedCallId(call.callId)}
                            />
                        ))
                    )}
                </div>
            </div>

            <div
                className={`cd-wa-chat-area${activeCall || selectedQueueCall ? " cd-wa-chat-area-call-immersive" : ""}`}
            >
                {activeCall ? (
                    <CallSessionLive
                        activeCall={activeCall}
                        callMuted={callMuted}
                        micStream={agentMicStream}
                        customerAudioStream={customerAudioStream}
                        onHangup={onHangup}
                        onToggleMute={onToggleMute}
                    />
                ) : selectedQueueCall ? (
                    <CallSessionRinging
                        call={selectedQueueCall}
                        onAccept={handleAcceptSelected}
                    />
                ) : (
                    <div className="cd-chat-placeholder">
                        <div className="cd-placeholder-icon-wrap">
                            <PhoneIcon className="cd-placeholder-icon" />
                        </div>
                        <h3 className="cd-placeholder-title">Your calls</h3>
                        <p className="cd-placeholder-text">
                            Select a call from the list on the left to accept.
                        </p>
                    </div>
                )}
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
/* ═══════════════════════════════════════
   PROFILE VIEW
 ═══════════════════════════════════════ */
function ProfileView({ user }) {
    return (
        <div className="cd-profile-layout">
            <div className="cd-page-heading">
                <h1>My Profile</h1>
                <p>Manage your professional account and performance statistics.</p>
            </div>

            <div className="cd-profile-card">
                <div className="cd-profile-header">
                    <div className="cd-profile-avatar-large">
                        {user.avatar ? <img src={user.avatar} alt="Profile" /> : user.initials}
                    </div>
                    <div className="cd-profile-summary">
                        <h2>{user.name}</h2>
                        <p>{user.email}</p>
                        <span className="cd-role-badge">Agent</span>
                    </div>
                </div>

                <div className="cd-profile-stats-grid">
                    <div className="cd-p-stat">
                        <span className="cd-p-stat-val">Today</span>
                        <span className="cd-p-stat-label">Shift Status: Active</span>
                    </div>
                    <div className="cd-p-stat">
                        <span className="cd-p-stat-val">Level</span>
                        <span className="cd-p-stat-label">Senior Support Agent</span>
                    </div>
                </div>
            </div>

            <style>{`
                .cd-profile-layout { padding: 24px; animation: fadeIn 0.4s ease-out; }
                .cd-profile-card { background: rgba(255, 255, 255, 0.7); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); border: 1px solid rgba(255, 255, 255, 0.5); border-radius: 24px; padding: 40px; box-shadow: 0 12px 40px rgba(4, 40, 53, 0.05); margin-top: 24px; transition: transform 0.3s ease; }
                .cd-profile-card:hover { transform: translateY(-4px); box-shadow: 0 16px 48px rgba(4, 40, 53, 0.08); }
                .cd-profile-header { display: flex; align-items: center; gap: 32px; margin-bottom: 40px; padding-bottom: 40px; border-bottom: 1px solid rgba(4, 40, 53, 0.08); }
                .cd-profile-avatar-large { width: 120px; height: 120px; border-radius: 50%; background: linear-gradient(135deg, #042835, #084960); color: #CAF301; display: flex; align-items: center; justify-content: center; fontSize: 40px; fontWeight: 700; overflow: hidden; box-shadow: 0 8px 24px rgba(4, 40, 53, 0.2); border: 4px solid rgba(255, 255, 255, 0.5); }
                .cd-profile-avatar-large img { width: 100%; height: 100%; object-fit: cover; }
                .cd-profile-summary h2 { font-size: 32px; color: #042835; margin: 0 0 8px 0; letter-spacing: -0.5px; }
                .cd-profile-summary p { font-size: 16px; color: #666; margin: 0 0 16px 0; }
                .cd-role-badge { background: #CAF301; color: #042835; padding: 6px 16px; border-radius: 30px; font-size: 14px; font-weight: 600; box-shadow: 0 4px 12px rgba(202, 243, 1, 0.4); }
                .cd-profile-stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 24px; }
                .cd-p-stat { padding: 24px; background: rgba(255, 255, 255, 0.5); border-radius: 16px; display: flex; flex-direction: column; gap: 8px; border: 1px solid rgba(255, 255, 255, 0.8); }
                .cd-p-stat-val { font-size: 20px; font-weight: 700; color: #042835; }
                .cd-p-stat-label { font-size: 14px; color: #666; }
            `}</style>
        </div>
    );
}

/* ═══════════════════════════════════════
   MAIN DASHBOARD COMPONENT
═══════════════════════════════════════ */
/* ═══════════════════════════════════════
   INCOMING CALL OVERLAY
═══════════════════════════════════════ */
// eslint-disable-next-line no-unused-vars
function IncomingCallOverlay({ callInfo, onAnswer }) {
    return (
        <div className="cd-call-overlay">
            <div className="cd-call-overlay-card">
                <div className="cd-call-pulse-ring" />
                <div className="cd-call-avatar-big">
                    {(callInfo.customerName || 'CU').substring(0, 2).toUpperCase()}
                </div>
                <p className="cd-call-overlay-label">Incoming Call</p>
                <p className="cd-call-overlay-name">{callInfo.customerName || 'Customer'}</p>
                <p className="cd-call-overlay-sub">Voice Call • Now</p>
                <div className="cd-call-overlay-actions">
                    <button className="cd-call-btn cd-call-answer" onClick={onAnswer} title="Answer">
                        <PhoneIcon style={{ width: 26, height: 26 }} />
                    </button>
                </div>
            </div>
        </div>
    );
}

/* ═══════════════════════════════════════
   ACTIVE CALL PANEL
═══════════════════════════════════════ */
function ActiveCallPanel({ callInfo, muted, onToggleMute }) {
    const [elapsed, setElapsed] = useState(0);
    const [isExpanded, setIsExpanded] = useState(false);

    useEffect(() => {
        const t = setInterval(() => setElapsed(s => s + 1), 1000);
        return () => clearInterval(t);
    }, []);

    const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

    if (isExpanded) {
        return (
            <div className="cd-call-overlay">
                <div className="cd-call-overlay-card" style={{ padding: '40px' }}>
                    <button
                        className="cd-btn-icon"
                        style={{ position: 'absolute', top: 16, right: 16, color: '#fff', background: 'transparent', border: 'none' }}
                        onClick={() => setIsExpanded(false)}
                        title="Minimize"
                    >
                        <ChevronDownIcon style={{ width: 24, height: 24 }} />
                    </button>

                    <div className="cd-call-avatar-big" style={{ marginBottom: 16 }}>
                        <div className="cd-call-pulse-ring active-ring" />
                        {(callInfo.customerName || 'CU').substring(0, 2).toUpperCase()}
                    </div>

                    <p className="cd-call-overlay-name">{callInfo.customerName || 'Customer'}</p>
                    <p className="cd-call-overlay-sub" style={{ fontSize: '28px', color: '#CAF301', margin: '16px 0', fontWeight: '300', fontVariantNumeric: 'tabular-nums', letterSpacing: '2px' }}>
                        {fmt(elapsed)}
                    </p>

                    <div className="cd-active-call-wave" style={{ justifyContent: 'center', marginBottom: '32px', height: '40px' }}>
                        {[...Array(7)].map((_, i) => <span key={i} className="cd-wave-bar" style={{ animationDelay: `${i * 0.12}s`, width: '4px', margin: '0 2px' }} />)}
                    </div>

                    <div className="cd-call-overlay-actions">
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                            <button className={`cd-call-btn cd-active-ctrl-btn${muted ? ' cd-ctrl-muted' : ''}`} onClick={onToggleMute} title={muted ? 'Unmute Mic' : 'Mute Mic'} style={{ background: muted ? 'rgba(255, 71, 87, 0.2)' : 'rgba(255,255,255,0.1)', color: muted ? '#ff4757' : '#fff' }}>
                                <MicrophoneIcon style={{ width: 26, height: 26, position: 'relative' }} />
                                {muted && <div style={{ position: 'absolute', width: '30px', height: '2px', background: '#ff4757', transform: 'rotate(45deg)' }} />}
                            </button>
                            <span style={{ fontSize: '12px', color: '#888' }}>{muted ? 'Unmute Mic' : 'Mute Mic'}</span>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="cd-active-call-bar" onClick={() => setIsExpanded(true)} style={{ cursor: 'pointer' }}>
            <div className="cd-active-call-wave">
                {[...Array(5)].map((_, i) => <span key={i} className="cd-wave-bar" style={{ animationDelay: `${i * 0.12}s` }} />)}
            </div>
            <div className="cd-active-call-info" style={{ flexGrow: 1 }}>
                <PhoneIcon style={{ width: 18, height: 18, color: '#22c55e' }} />
                <span className="cd-active-call-name">{callInfo.customerName || 'Customer'}</span>
                <span className="cd-active-call-timer">{fmt(elapsed)}</span>
            </div>
            <div className="cd-active-call-controls" onClick={(e) => e.stopPropagation()}>
                <button className={`cd-active-ctrl-btn${muted ? ' cd-ctrl-muted' : ''}`} style={{ position: 'relative' }} onClick={onToggleMute} title={muted ? 'Unmute Mic' : 'Mute Mic'}>
                    <MicrophoneIcon style={{ width: 18, height: 18 }} />
                    {muted && <div style={{ position: 'absolute', left: '50%', top: '50%', width: '22px', height: '2px', background: '#ff4757', transform: 'translate(-50%, -50%) rotate(45deg)' }} />}
                </button>
            </div>
        </div>
    );
}

/* ═══════════════════════════════════════
   MAIN DASHBOARD COMPONENT
═══════════════════════════════════════ */
/* ═══════════════════════════════════════
   NOTIFICATIONS DROPDOWN
   ═══════════════════════════════════════ */
function NotificationDropdown({ notifications, onMarkRead, onMarkAllRead, onClose }) {
    return (
        <div className="cd-notif-dropdown">
            <div className="cd-notif-header">
                <h3>Notifications</h3>
                {notifications.length > 0 && (
                    <button onClick={onMarkAllRead} className="cd-notif-mark-all">
                        Mark all as read
                    </button>
                )}
                <button onClick={onClose} className="cd-notif-close-mobile"><XMarkIcon /></button>
            </div>
            <div className="cd-notif-list">
                {notifications.length === 0 ? (
                    <div className="cd-notif-empty">
                        <BellIcon className="cd-notif-empty-icon" />
                        <p>No notifications yet</p>
                    </div>
                ) : (
                    notifications.map((n) => (
                        <div
                            key={n._id}
                            className={`cd-notif-item ${n.isRead ? '' : 'is-unread'}`}
                            onClick={() => onMarkRead(n._id)}
                        >
                            <div className="cd-notif-dot-wrap">
                                {!n.isRead && <div className="cd-notif-dot" />}
                            </div>
                            <div className="cd-notif-body">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                    <p className="cd-notif-title">{n.title}</p>
                                    <span className="cd-notif-time" style={{ fontSize: '10px', color: '#94a3b8' }}>
                                        {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </div>
                                <p className="cd-notif-msg">{n.message}</p>
                                <p className="cd-notif-sender" style={{ fontSize: '11px', color: '#137c9f', fontWeight: '600', marginTop: '4px' }}>
                                    From: {n.senderName || n.senderId?.name || 'System'}
                                </p>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}

function NatiqDashboard() {
    const location = useLocation();
    const navigate = useNavigate();

    const getActiveNavFromPath = (path) => {
        if (path.startsWith("/tickets")) return "Tickets";
        if (path.startsWith("/calls")) return "Calls";
        if (path.startsWith("/calendar")) return "Calendar";
        if (path.startsWith("/analytics")) return "Analytics";
        if (path.startsWith("/profile")) return "Profile";
        if (path.startsWith("/settings")) return "Settings";
        return "Dashboard";
    };

    const activeNav = getActiveNavFromPath(location.pathname);
    const [period, setPeriod] = useState("Monthly");
    const [refreshCount, setRefreshCount] = useState(0);
    // eslint-disable-next-line no-unused-vars
    const [chartTooltip, setChartTooltip] = useState(null);
    const [agentUser, setAgentUser] = useState(getAgentUser());

    // ── Dynamic dashboard data ──
    const [dashData, setDashData] = useState(null);
    const [dashLoading, setDashLoading] = useState(true);

    // ── Dynamic pending tickets count for badge ──
    const [pendingCount, setPendingCount] = useState(0);
    const [todayTasks, setTodayTasks] = useState([]);


    const [trackerTime, setTrackerTime] = useState(() => {
        const savedDate = localStorage.getItem("tracker_date");
        const today = new Date().toISOString().split("T")[0];
        if (savedDate !== today) {
            localStorage.setItem("tracker_date", today);
            localStorage.setItem("tracker_time", "0");
            return 0;
        }
        return parseInt(localStorage.getItem("tracker_time") || "0", 10);
    });
    const [trackerActive, setTrackerActive] = useState(true);

    // ── Call state ──
    const [availableCalls, setAvailableCalls] = useState([]); // only currently available/ringing calls
    const [activeCall, setActiveCall] = useState(null);       // same shape + answeredAt
    const [callMuted, setCallMuted] = useState(false);
    const [agentMicStream, setAgentMicStream] = useState(null);

    // ── Notifications state ──
    const [notifications, setNotifications] = useState([]);
    const [unreadNotifCount, setUnreadNotifCount] = useState(0);
    const [showNotifDropdown, setShowNotifDropdown] = useState(false);
    const [customerAudioStream, setCustomerAudioStream] = useState(null);
    const callSocketRef = useRef(null);
    const peerRef = useRef(null);           // RTCPeerConnection
    const localStreamRef = useRef(null);    // local MediaStream
    const remoteAudioRef = useRef(null);    // <audio> element for remote stream
    const callStartedAtRef = useRef(null);
    const activeCallRef = useRef(null);
    const availableCallsRef = useRef([]);
    const adminSocketRef = useRef(null);
    const incomingCall = availableCalls[0] || null;

    // Recording Refs
    const mediaRecorderRef = useRef(null);
    const recordedChunksRef = useRef([]);
    const audioContextRef = useRef(null);

    // Ringtone Refs
    const ringtoneAudioCtxRef = useRef(null);
    const ringtoneIntervalRef = useRef(null);

    // Fetch dashboard data from backend
    const fetchDashboard = useCallback(async () => {
        try {
            setDashLoading(true);
            const data = await agentApi.getDashboardOverview();
            setDashData(data.dashboard || data);
            // Update agent user info from profile returned by dashboard
            const prof = (data.dashboard || data)?.profile;
            if (prof) {
                const nameParts = (prof.name || "Agent").split(" ");
                const initials = nameParts.map((p) => p[0]).join("").toUpperCase().slice(0, 2);
                setAgentUser({
                    name: prof.name || "Agent",
                    email: prof.email || "",
                    initials,
                    avatar: prof.profileImage || null,
                    id: prof._id || null,
                });
            }
        } catch (err) {
            console.error("Dashboard fetch error:", err);
        } finally {
            setDashLoading(false);
            setRefreshCount(c => c + 1);
        }
    }, []);

    // Fetch pending ticket count for sidebar badge
    const fetchPendingCount = useCallback(async () => {
        try {
            const data = await agentApi.getTickets("?queue=unassigned");
            const count = data.tickets?.length || data.total || 0;
            setPendingCount(count);
        } catch (err) {
            console.error("Pending count fetch error:", err);
        }
    }, []);

    const fetchTodayTasks = useCallback(async () => {
        try {
            const today = new Date().toISOString().split('T')[0];
            const data = await agentApi.getTasks(today);
            setTodayTasks(data || []);
        } catch (err) {
            console.error("Fetch today tasks error:", err);
        }
    }, []);

    const fetchNotifications = useCallback(async () => {
        try {
            const data = await agentApi.getNotifications();
            setNotifications(data.notifications || []);
            setUnreadNotifCount(data.unreadCount || 0);
        } catch (err) {
            console.error("Fetch notifications error:", err);
        }
    }, []);

    const handleMarkNotifRead = async (id) => {
        try {
            await agentApi.markNotificationAsRead(id);
            setNotifications((prev) =>
                prev.map(n => n._id === id ? { ...n, isRead: true } : n)
            );
            setUnreadNotifCount(c => Math.max(0, c - 1));
        } catch (err) {
            console.error("Mark read error:", err);
        }
    };

    const handleMarkAllNotifsRead = async () => {
        try {
            await agentApi.markAllNotificationsAsRead();
            setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
            setUnreadNotifCount(0);
        } catch (err) {
            console.error("Mark all read error:", err);
        }
    };


    useEffect(() => {
        fetchDashboard();
        fetchPendingCount();
        fetchTodayTasks();
        fetchNotifications();
        // Refresh periodically
        const interval = setInterval(() => {
            fetchDashboard();
            fetchPendingCount();
            fetchTodayTasks();
            fetchNotifications();
        }, 30000); // Every 30s
        return () => clearInterval(interval);
    }, [fetchDashboard, fetchPendingCount, fetchTodayTasks, fetchNotifications]);


    useEffect(() => {
        let interval = null;
        if (trackerActive) {
            interval = setInterval(() => {
                setTrackerTime((t) => {
                    const nextTime = t + 1;
                    localStorage.setItem("tracker_time", nextTime.toString());

                    // Periodic check for day change (e.g., if user leaves tab open overnight)
                    const savedDate = localStorage.getItem("tracker_date");
                    const today = new Date().toISOString().split("T")[0];
                    if (savedDate !== today) {
                        localStorage.setItem("tracker_date", today);
                        return 0;
                    }

                    return nextTime;
                });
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

    // ── Extract dynamic values from dashData ──
    const uiKpis = dashData?.uiKpis || {};
    const callStats = dashData?.callStats || {};
    const channelDist = dashData?.channelDistribution || [];
    const goalTickets = uiKpis?.goalTickets || {};
    const avgFeedback = uiKpis?.avgFeedback || 0;
    const csatScore = uiKpis?.csatScore || 0;
    const tasks = dashData?.tasks || {};

    // Build channel bar data from backend or fallback
    const channelBarData = channelDist.length > 0
        ? channelDist.map(c => ({ name: c.channel || "Unknown", percent: c.percentage || 0 }))
        : [{ name: "No data", percent: 0 }];

    // ── Time-series chart data ──
    const timeSeries = dashData?.timeSeries || {};
    const assignedSeries = useMemo(
        () => filterByPeriod(timeSeries.assignedPerDay || [], period),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [timeSeries.assignedPerDay, period]
    );
    const resolvedSeries = useMemo(
        () => filterByPeriod(timeSeries.resolvedPerDay || [], period),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [timeSeries.resolvedPerDay, period]
    );
    const sharedMax = useMemo(
        () => Math.max(...assignedSeries.map(d => d.count || 0), ...resolvedSeries.map(d => d.count || 0), 1),
        [assignedSeries, resolvedSeries]
    );
    // eslint-disable-next-line no-unused-vars
    const darkChartPoints = useMemo(() => buildChartPoints(assignedSeries, sharedMax), [assignedSeries, sharedMax]);
    // eslint-disable-next-line no-unused-vars
    const limeChartPoints = useMemo(() => buildChartPoints(resolvedSeries, sharedMax), [resolvedSeries, sharedMax]);
    // eslint-disable-next-line no-unused-vars
    const chartYLabels = useMemo(
        () => [sharedMax, Math.round(sharedMax * 0.75), Math.round(sharedMax * 0.5), Math.round(sharedMax * 0.25), 0],
        [sharedMax]
    );
    // eslint-disable-next-line no-unused-vars
    const chartXLabels = useMemo(() => {
        const src = assignedSeries.length ? assignedSeries : resolvedSeries;
        if (!src.length) return [];
        const step = Math.max(1, Math.floor(src.length / 6));
        return src
            .filter((_, i) => i % step === 0 || i === src.length - 1)
            .map(d => new Date(d.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
    }, [assignedSeries, resolvedSeries]);

    const rechartsData = useMemo(() => {
        const dateMap = {};
        assignedSeries.forEach(d => {
            dateMap[d.date] = { ...dateMap[d.date], assigned: d.count || 0 };
        });
        resolvedSeries.forEach(d => {
            dateMap[d.date] = { ...dateMap[d.date], resolved: d.count || 0 };
        });

        let data = Object.keys(dateMap).sort().map(date => ({
            name: new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            assigned: dateMap[date].assigned || 0,
            resolved: dateMap[date].resolved || 0,
        }));

        // Inject a visual wave if there's only 2 data points to prevent a boring straight line
        if (data.length === 2) {
            const mid = {
                name: '',
                assigned: Math.max(0, (data[0].assigned + data[1].assigned) / 2 + 0.5),
                resolved: Math.max(0, (data[0].resolved + data[1].resolved) / 2 - 0.5),
            };
            data = [data[0], mid, data[1]];
        }

        return data;
    }, [assignedSeries, resolvedSeries]);

    const stopRingtone = useCallback(() => {
        if (ringtoneIntervalRef.current) {
            clearInterval(ringtoneIntervalRef.current);
            ringtoneIntervalRef.current = null;
        }
    }, []);

    // Sync refs with state so that closures can access the latest values
    useEffect(() => {
        activeCallRef.current = activeCall;
        availableCallsRef.current = availableCalls;
    }, [activeCall, availableCalls]);

    useEffect(() => {
        if (!activeCall && availableCalls.length === 0) {
            stopRingtone();
        }
    }, [activeCall, availableCalls, stopRingtone]);

    // ── Synthetic Ringtone ──
    const playRingtone = useCallback(() => {
        try {
            stopRingtone(); // one interval only — multiple call:incoming was stacking intervals
            if (!ringtoneAudioCtxRef.current) {
                ringtoneAudioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();
            }
            const ctx = ringtoneAudioCtxRef.current;
            if (ctx.state === 'suspended') ctx.resume();

            const playBeeps = () => {
                const playSingleBeep = (startTime) => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();

                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(440, startTime);
                    osc.frequency.setValueAtTime(480, startTime); // dual tone classic SIP ring

                    gain.gain.setValueAtTime(0, startTime);
                    gain.gain.linearRampToValueAtTime(0.5, startTime + 0.05); // fade in
                    gain.gain.setValueAtTime(0.5, startTime + 0.4);
                    gain.gain.linearRampToValueAtTime(0, startTime + 0.5); // fade out

                    osc.connect(gain);
                    gain.connect(ctx.destination);

                    osc.start(startTime);
                    osc.stop(startTime + 0.5);
                };

                const now = ctx.currentTime;
                playSingleBeep(now);
                playSingleBeep(now + 0.6); // second beep after 0.1s gap
            };

            playBeeps();
            ringtoneIntervalRef.current = setInterval(playBeeps, 3000); // repeat every 3s
        } catch (e) {
            console.error('[Ringtone] Failed to play:', e);
        }
    }, [stopRingtone]);

    // ── Call socket setup ──
    useEffect(() => {
        const token = localStorage.getItem('agent_token');
        if (!token) return;

        const socket = io(`${process.env.REACT_APP_SOCKET_URL || ''}/calls`, { auth: { token } });
        callSocketRef.current = socket;

        // Admin socket for notifications and ticket updates
        const adminSocket = io(`${process.env.REACT_APP_SOCKET_URL || ''}/admin`, { auth: { token } });
        adminSocketRef.current = adminSocket;

        adminSocket.on('notification:new', (notif) => {
            setNotifications((prev) => [notif, ...prev]);
            setUnreadNotifCount((c) => c + 1);
        });

        adminSocket.on('ticket:new', () => {
            fetchPendingCount();
            fetchDashboard();
        });

        adminSocket.on('ticket:updated', () => {
            fetchPendingCount();
            fetchDashboard();
        });

        socket.on('connect', () => console.log('[Calls] socket connected'));
        socket.on('connect_error', (err) => console.error('[Calls] connect error:', err.message));

        // Incoming call from a customer
        socket.on('call:incoming', (data) => {
            console.log('[Calls] incoming:', data);
            setAvailableCalls((prev) => {
                const exists = prev.some((c) => c.callId === data.callId);
                if (exists) return prev;
                const next = [...prev, data].sort((a, b) => new Date(a.startedAt || a.createdAt || Date.now()) - new Date(b.startedAt || b.createdAt || Date.now()));
                return next;
            });
            if (!activeCallRef.current) playRingtone();
        });

        // Customer accepted our 'accept' → start WebRTC as answerer
        socket.on('call:offer', async ({ callId, sdp }) => {
            if (!peerRef.current) return;
            try {
                await peerRef.current.setRemoteDescription(new RTCSessionDescription(sdp));
                const answer = await peerRef.current.createAnswer();
                await peerRef.current.setLocalDescription(answer);
                socket.emit('call:answer', { callId, sdp: answer });
            } catch (err) {
                console.error('[Calls] SDP answer error:', err);
            }
        });

        socket.on('call:ice-candidate', ({ candidate }) => {
            if (peerRef.current && candidate) {
                peerRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch(console.warn);
            }
        });

        socket.on('call:ended', ({ callId, endedBy, duration }) => {
            console.log('[Calls] ended', callId, 'by', endedBy, 'duration', duration);
            setAvailableCalls((prev) => prev.filter((call) => call.callId !== callId));
            cleanupCall(duration || 0, endedBy || 'customer');
        });

        socket.on('call:rejected', ({ callId }) => {
            setAvailableCalls((prev) => prev.filter((call) => call.callId !== callId));
        });

        return () => { 
            socket.disconnect(); 
            adminSocket.disconnect();
        };
        // eslint-disable-next-line
    }, [fetchPendingCount, fetchDashboard]);

    // Setup Call Recording
    const startRecording = useCallback(() => {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            audioContextRef.current = ctx;
            const dest = ctx.createMediaStreamDestination();

            if (localStreamRef.current && localStreamRef.current.getAudioTracks().length > 0) {
                const localSource = ctx.createMediaStreamSource(localStreamRef.current);
                localSource.connect(dest);
            }

            if (remoteAudioRef.current && remoteAudioRef.current.srcObject) {
                const remoteSource = ctx.createMediaStreamSource(remoteAudioRef.current.srcObject);
                remoteSource.connect(dest);
            }

            const recorder = new MediaRecorder(dest.stream);
            mediaRecorderRef.current = recorder;
            recordedChunksRef.current = [];

            recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) {
                    recordedChunksRef.current.push(e.data);
                }
            };
            recorder.start(1000); // collect 1s chunks
            console.log('[Recording] Started');
        } catch (err) {
            console.error('[Recording] Failed to start:', err);
        }
    }, []);

    const stopAndUploadRecording = useCallback(async (callId) => {
        if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') return;

        return new Promise((resolve) => {
            mediaRecorderRef.current.onstop = async () => {
                const blob = new Blob(recordedChunksRef.current, { type: 'audio/webm' });
                recordedChunksRef.current = [];
                console.log(`[Recording] Stopped. Blob size: ${blob.size}`);

                if (blob.size > 0 && callId) {
                    try {
                        await agentApi.uploadRecording(callId, blob);
                        console.log('[Recording] Uploaded successfully');
                    } catch (err) {
                        console.error('[Recording] Upload failed:', err);
                    }
                }

                if (audioContextRef.current) {
                    audioContextRef.current.close().catch(console.error);
                    audioContextRef.current = null;
                }
                resolve();
            };
            mediaRecorderRef.current.stop();
        });
    }, []);

    const cleanupCall = useCallback(async (duration, endedBy) => {
        console.log('[Calls] Cleanup WebRTC, duration =', duration);

        const callSnap = activeCallRef.current;
        const currentCallId = callSnap?.callId;

        // Save to backend FIRST so it doesn't fail if recording fails
        if (callSnap) {
            try {
                await agentApi.saveCall({
                    callId: callSnap.callId,
                    customerId: callSnap.customerId,
                    customerName: callSnap.customerName,
                    status: duration > 0 ? 'ended' : 'missed',
                    startedAt: callSnap.startedAt,
                    answeredAt: callSnap.answeredAt || null,
                    endedAt: new Date().toISOString(),
                    duration: Math.round(duration),
                    endedBy,
                });
                console.log('[Calls] saveCall successful');
            } catch (e) {
                console.error('saveCall error:', e);
            }
        }

        // Stop recording and upload
        if (currentCallId) {
            await stopAndUploadRecording(currentCallId).catch(console.error);
        }

        setAgentMicStream(null);
        setCustomerAudioStream(null);

        // Stop local stream
        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach(t => t.stop());
            localStreamRef.current = null;
        }
        // Close peer
        if (peerRef.current) {
            peerRef.current.close();
            peerRef.current = null;
        }

        setActiveCall(null);
        setCallMuted(false);
        callStartedAtRef.current = null;
        if ((availableCallsRef.current || []).length === 0) stopRingtone();
    }, [stopAndUploadRecording, stopRingtone]);

    const handleAnswerCall = useCallback(async (targetCallId = null) => {
        const targetCall = targetCallId
            ? (availableCallsRef.current || []).find((call) => call.callId === targetCallId)
            : (availableCallsRef.current || [])[0];
        if (!targetCall) return;
        const call = { ...targetCall, answeredAt: new Date().toISOString() };
        setActiveCall(call);
        setAvailableCalls((prev) => prev.filter((item) => item.callId !== call.callId));
        callStartedAtRef.current = Date.now();
        if ((availableCallsRef.current || []).length <= 1) stopRingtone();

        // Emit accept so server notifies customer
        callSocketRef.current?.emit('call:accept', { callId: call.callId });

        // Setup WebRTC
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            localStreamRef.current = stream;
            setAgentMicStream(stream);

            const pc = new RTCPeerConnection({
                iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
            });
            peerRef.current = pc;

            stream.getTracks().forEach(t => pc.addTrack(t, stream));

            pc.ontrack = (event) => {
                const remoteStream = event.streams[0];
                if (remoteStream) {
                    setCustomerAudioStream(remoteStream);
                }
                if (remoteAudioRef.current && remoteStream) {
                    remoteAudioRef.current.srcObject = remoteStream;
                    remoteAudioRef.current.play().catch(console.warn);
                }
                if (remoteStream) {
                    setTimeout(() => startRecording(), 500);
                }
            };

            pc.onicecandidate = ({ candidate }) => {
                if (candidate) {
                    callSocketRef.current?.emit('call:ice-candidate', { callId: call.callId, candidate });
                }
            };

            pc.oniceconnectionstatechange = () => {
                console.log('[Calls] ICE state:', pc.iceConnectionState);
            };
        } catch (err) {
            console.error('[Calls] getUserMedia error:', err);
            alert('Could not access microphone. Please allow microphone access.');
            setActiveCall(null);
            setAvailableCalls((prev) => [targetCall, ...prev].sort((a, b) => new Date(a.startedAt || a.createdAt || Date.now()) - new Date(b.startedAt || b.createdAt || Date.now())));
        }
    }, [startRecording, stopRingtone]);

    const handleToggleMute = useCallback(() => {
        if (localStreamRef.current) {
            localStreamRef.current.getAudioTracks().forEach(t => {
                t.enabled = callMuted; // toggle
            });
        }
        setCallMuted(m => !m);
    }, [callMuted]);

    const handleHangup = useCallback(() => {
        const duration = callStartedAtRef.current
            ? Math.round((Date.now() - callStartedAtRef.current) / 1000)
            : 0;
        callSocketRef.current?.emit('call:end', {
            callId: activeCall?.callId,
            endedBy: 'agent',
            duration,
        });
        cleanupCall(duration, 'agent');
    }, [activeCall, cleanupCall]);

    // Handle logout
    const handleNavClick = (key) => {
        if (key === "Logout") {
            localStorage.removeItem("agent_token");
            localStorage.removeItem("agent_user");
            window.location.href = "/";
            return;
        }

        const pathMap = {
            Dashboard: "/dashboard",
            Tickets: "/tickets",
            Calls: "/calls",
            Calendar: "/calendar",
            Analytics: "/analytics",
            Profile: "/profile",
            Settings: "/settings"
        };

        if (pathMap[key]) {
            navigate(pathMap[key]);
        }
    };

    return (
        <div className="cd-layout">
            {/* Hidden audio element for remote stream */}
            <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />

            {/* Incoming call notification */}
            {incomingCall && !activeCall && (
                <div className="cd-call-notification">
                    <div className="cd-call-notification-content">
                        <PhoneIcon className="cd-call-notification-icon" />
                        <span>Incoming call from {incomingCall.customerName}</span>
                        <button className="cd-call-notification-btn" onClick={() => navigate("/calls")}>View Calls</button>
                    </div>
                </div>
            )}

            {activeCall && activeNav !== "Calls" && (
                <ActiveCallPanel callInfo={activeCall} muted={callMuted} onToggleMute={handleToggleMute} />
            )}

            {/* ── Left Sidebar ── */}
            <aside className="cd-sidebar">
                <div className="cd-sidebar-logo" onClick={() => navigate("/dashboard")} style={{ cursor: 'pointer' }}>
                    <img src={logo} alt="NATIQ" />
                </div>
                <nav className="cd-sidebar-nav">
                    <p className="cd-nav-label">Menu</p>
                    <ul className="cd-nav-list">
                        {MENU_KEYS.map(({ key, Icon, hasBadge, hasCallBadge }) => (
                            <li
                                key={key}
                                className={`cd-nav-item${activeNav === key ? ' cd-nav-active' : ''}`}
                                onClick={() => handleNavClick(key)}
                            >
                                <Icon className="cd-nav-icon" />
                                <span className="cd-nav-text">{key}</span>
                                {hasBadge && pendingCount > 0 && (
                                    <span className="cd-badge">+{pendingCount}</span>
                                )}
                                {hasCallBadge && availableCalls.length > 0 && (
                                    <span className="cd-badge" style={{ background: '#FF4757', color: '#fff' }}>{availableCalls.length}</span>
                                )}
                            </li>
                        ))}
                    </ul>
                    <p className="cd-nav-label">General</p>
                    <ul className="cd-nav-list">
                        {GENERAL_KEYS.map(({ key, Icon }) => (
                            <li
                                key={key}
                                className={`cd-nav-item${activeNav === key ? ' cd-nav-active' : ''}`}
                                onClick={() => handleNavClick(key)}
                            >
                                <Icon className="cd-nav-icon" />
                                <span className="cd-nav-text">{key}</span>
                            </li>
                        ))}
                    </ul>
                </nav>
            </aside>

            {/* ── Main Panel ── */}
            <div className="cd-right-panel">

                {/* ── Top Bar ── */}
                <header className="cd-topbar">
                    <div className="cd-topbar-left">
                        <div className="cd-search-wrap">
                            <MagnifyingGlassIcon className="cd-search-icon" />
                            <input className="cd-search" type="text" placeholder="Search task" />
                        </div>
                    </div>

                    <div className="cd-topbar-actions">
                        <button className="cd-icon-btn" aria-label="Messages">
                            <EnvelopeIcon className="cd-topbar-icon" />
                        </button>
                        <button className="cd-icon-btn" aria-label="Notifications" onClick={() => setShowNotifDropdown(!showNotifDropdown)} style={{ position: 'relative' }}>
                            <BellIcon className="cd-topbar-icon" />
                            {unreadNotifCount > 0 && <span className="cd-notif-badge">{unreadNotifCount}</span>}
                        </button>
                        {showNotifDropdown && (
                            <NotificationDropdown
                                notifications={notifications}
                                onMarkRead={handleMarkNotifRead}
                                onMarkAllRead={handleMarkAllNotifsRead}
                                onClose={() => setShowNotifDropdown(false)}
                            />
                        )}
                        <div className="cd-user-info" onClick={() => navigate("/profile")} style={{ cursor: 'pointer' }}>
                            <div className="cd-avatar">
                                {agentUser.avatar ? <img src={agentUser.avatar} alt="avatar" /> : agentUser.initials}
                            </div>
                            <div className="cd-user-text">
                                <span className="cd-user-name">{agentUser.name}</span>
                                <span className="cd-user-email">{agentUser.email}</span>
                            </div>
                        </div>
                    </div>
                </header>

                {/* ── Main Content ── */}
                <main className="cd-main">

                    {/* ── Tickets view ── */}
                    {activeNav === "Tickets" && <TicketsView />}

                    {/* ── Calls view ── */}
                    {activeNav === "Calls" && (
                        <CallsView
                            availableCalls={availableCalls}
                            activeCall={activeCall}
                            callMuted={callMuted}
                            agentMicStream={agentMicStream}
                            customerAudioStream={customerAudioStream}
                            onAcceptCall={handleAnswerCall}
                            onHangup={handleHangup}
                            onToggleMute={handleToggleMute}
                        />
                    )}

                    {/* ── Analytics view ── */}
                    {activeNav === "Analytics" && <AnalyticsView />}

                    {/* ── Calendar view ── */}
                    {activeNav === "Calendar" && <CalendarView />}

                    {/* ── Profile view ── */}
                    {activeNav === "Profile" && <ProfileView user={agentUser} />}

                    {/* ── Dashboard view ── */}
                    {activeNav !== "Tickets" && activeNav !== "Calls" && activeNav !== "Analytics" && activeNav !== "Calendar" && activeNav !== "Profile" && <>
                        <div className={`cd-bento-layout ${dashLoading ? "cd-dashboard-loading" : ""}`}>
                            {/* ── Welcome Header ── */}
                            <div className="cd-bento-header">
                                <div>
                                    <h1>Welcome back, {agentUser.name.split(" ")[0]}!</h1>
                                    <p>Here is what's happening with your tasks today.</p>
                                </div>
                                <div className="cd-bento-date">
                                    {new Date().toLocaleDateString("en-US", { weekday: 'long', month: 'long', day: 'numeric' })}
                                </div>
                            </div>

                            <div className="cd-bento-kpis">
                                <StatCardDark
                                    title="Assigned Tickets"
                                    value={uiKpis.assignedTickets ?? 0}
                                    note="Assigned to you by a Team Leader"
                                    badge={uiKpis.assignedTickets > 0 ? `${uiKpis.assignedTickets}+` : ""}
                                    loading={dashLoading}
                                    pulseKey={refreshCount}
                                    icon={ClipboardDocumentCheckIcon}
                                    style={{ '--card-delay': '0ms' }}
                                    onClick={() => navigate("/tickets?filter=Assigned")}
                                />
                                <StatCardLight
                                    title="Pending Tickets"
                                    value={uiKpis.pendingTickets ?? 0}
                                    note="Awaiting assignment"
                                    badge={pendingCount > 0 ? `${pendingCount}+` : "0"}
                                    loading={dashLoading}
                                    pulseKey={refreshCount}
                                    icon={TicketIcon}
                                    accent="#f59e0b"
                                    style={{ '--card-delay': '60ms' }}
                                    onClick={() => navigate("/tickets?filter=Pending")}
                                />
                                <StatCardLight
                                    title="Avg. Response Time"
                                    value={dashLoading ? null : (uiKpis.avgLateReplyString || null)}
                                    note="First response time"
                                    badge={uiKpis.avgLateReplySec ?? ""}
                                    loading={dashLoading}
                                    pulseKey={refreshCount}
                                    icon={BoltIcon}
                                    accent="#3b82f6"
                                    style={{ '--card-delay': '120ms' }}
                                />
                                <StatCardLight
                                    title="Avg. Call Duration"
                                    value={dashLoading ? null : (uiKpis.avgCallDurationString || null)}
                                    note="Average voice session"
                                    badge={(callStats.totalCalls ?? 0) > 0 ? `${callStats.totalCalls} calls` : ""}
                                    loading={dashLoading}
                                    pulseKey={refreshCount}
                                    icon={PhoneIcon}
                                    accent="#22c55e"
                                    style={{ '--card-delay': '180ms' }}
                                />
                            </div>

                            {/* ── Main Bento Grid ── */}
                            <div className="cd-bento-main">

                                {/* ── Left Column ── */}
                                <div className="cd-bento-left">
                                    {/* Big Line Chart */}
                                    <div className="cd-chart-big-card">
                                        <div className="cd-chart-big-header">
                                            <div>
                                                <p className="cd-chart-big-title">Performance Trend</p>
                                                <p className="cd-chart-big-sub">Tickets vs Calls processed</p>
                                            </div>
                                            <PeriodDropdown value={period} onChange={setPeriod} />
                                        </div>
                                        <div className="cd-chart-area" style={{ height: '220px', padding: '10px 0 0 0' }}>
                                            <ResponsiveContainer width="100%" height="100%">
                                                <AreaChart data={rechartsData} margin={{ top: 5, right: 20, left: -20, bottom: 5 }}>
                                                    <defs>
                                                        <linearGradient id="colorAssigned" x1="0" y1="0" x2="0" y2="1">
                                                            <stop offset="5%" stopColor="#0d2137" stopOpacity={0.3} />
                                                            <stop offset="95%" stopColor="#0d2137" stopOpacity={0} />
                                                        </linearGradient>
                                                        <linearGradient id="colorResolved" x1="0" y1="0" x2="0" y2="1">
                                                            <stop offset="5%" stopColor="#CAF301" stopOpacity={0.4} />
                                                            <stop offset="95%" stopColor="#CAF301" stopOpacity={0} />
                                                        </linearGradient>
                                                    </defs>
                                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f2f5" />
                                                    <XAxis
                                                        dataKey="name"
                                                        axisLine={false}
                                                        tickLine={false}
                                                        tick={{ fontSize: 11, fill: '#9ca3af' }}
                                                        minTickGap={20}
                                                    />
                                                    <YAxis
                                                        axisLine={false}
                                                        tickLine={false}
                                                        tick={{ fontSize: 11, fill: '#9ca3af' }}
                                                    />
                                                    <RechartsTooltip
                                                        contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}
                                                    />
                                                    <Area
                                                        type="natural"
                                                        dataKey="assigned"
                                                        name="Assigned"
                                                        stroke="#0d2137"
                                                        fillOpacity={1}
                                                        fill="url(#colorAssigned)"
                                                        strokeWidth={3}
                                                        activeDot={{ r: 6, fill: '#0d2137', stroke: '#fff', strokeWidth: 2 }}
                                                    />
                                                    <Area
                                                        type="natural"
                                                        dataKey="resolved"
                                                        name="Resolved"
                                                        stroke="#CAF301"
                                                        fillOpacity={1}
                                                        fill="url(#colorResolved)"
                                                        strokeWidth={3}
                                                        activeDot={{ r: 6, fill: '#CAF301', stroke: '#0d2137', strokeWidth: 2 }}
                                                    />
                                                    <Legend
                                                        verticalAlign="bottom"
                                                        height={36}
                                                        iconType="circle"
                                                        wrapperStyle={{ fontSize: '12px', color: '#6b7280' }}
                                                    />
                                                </AreaChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>

                                </div>

                                {/* ── Right Column ── */}
                                <div className="cd-bento-right">

                                    {/* Time Tracker */}
                                    <div className="cd-timetracker-card cd-timetracker-sleek">
                                        <div className="cd-tt-info">
                                            <p className="cd-timetracker-title">Current Shift Time</p>
                                            <p className="cd-timetracker-time">{formatTime(trackerTime)}</p>
                                        </div>
                                        <div className="cd-timetracker-actions">
                                            <button className="cd-tt-btn cd-tt-pause" onClick={() => setTrackerActive(!trackerActive)}>
                                                {trackerActive ? <><b className="cd-tt-pause-bar"></b><b className="cd-tt-pause-bar"></b></> : <b className="cd-tt-play-triangle"></b>}
                                            </button>
                                            <button className="cd-tt-btn cd-tt-stop" onClick={() => { setTrackerActive(false); setTrackerTime(0); }}>
                                                <b className="cd-tt-stop-square"></b>
                                            </button>
                                        </div>
                                    </div>

                                    {/* Today's Tasks Summary Card */}
                                    <div className="cd-stat-card cd-tasks-overview-card" style={{ flex: 1 }}>
                                        <div className="cd-stat-card-header">
                                            <p className="cd-stat-title">Today's Reminder</p>
                                            <div className="cd-stat-header-right">
                                                <button className="cd-goal-link" onClick={() => navigate("/calendar")}>
                                                    <ArrowUpRightIcon className="cd-icon-link" />
                                                </button>
                                            </div>
                                        </div>
                                        <div className="cd-tasks-list-mini">
                                            {todayTasks.length === 0 ? (
                                                <p className="cd-tasks-empty-text">No tasks for today</p>
                                            ) : (
                                                todayTasks.slice(0, 3).map((task) => (
                                                    <div key={task._id} className="cd-task-item-mini">
                                                        <div className={`cd-task-dot ${task.done ? 'is-done' : ''}`} />
                                                        <span className={`cd-task-title-mini ${task.done ? 'is-done' : ''}`}>
                                                            {task.title}
                                                        </span>
                                                        {task.time && <span className="cd-task-time-mini">{task.time}</span>}
                                                    </div>
                                                ))
                                            )}
                                            {todayTasks.length > 3 && (
                                                <p className="cd-tasks-more-link" onClick={() => navigate("/calendar")}>
                                                    + {todayTasks.length - 3} more in calendar
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* ── Bottom Bento Row ── */}
                            <div className="cd-bento-bottom">
                                {/* Sub-split: Tickets Stats & Goals */}
                                <div className="cd-bento-contents" style={{ display: 'contents' }}>
                                    <div className="cd-chart-card">
                                        <p className="cd-chart-title">Channels Breakdown</p>
                                        {channelBarData.map((ch) => (
                                            <div key={ch.name} className="cd-bar-row">
                                                <span className="cd-bar-label">{ch.name}</span>
                                                <div className="cd-bar-track">
                                                    <div className="cd-bar-fill" style={{ width: ch.percent + "%" }} />
                                                </div>
                                                <span className="cd-bar-pct">{ch.percent}%</span>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="cd-goal-tickets-card">
                                        <div className="cd-goal-tickets-header">
                                            <p className="cd-goal-tickets-title">Goal Tickets {goalTickets.total || 500}</p>
                                            <button className="cd-goal-link"><ArrowUpRightIcon className="cd-icon-link" /></button>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'center', margin: '24px 0 16px 0' }}>
                                            <div className="cd-goal-ring-wrap" style={{ position: 'relative', width: '80px', height: '80px' }}>
                                                <svg className="cd-goal-ring-svg" viewBox="0 0 80 80" style={{ width: '80px', height: '80px', display: 'block' }}>
                                                    <defs>
                                                        <linearGradient id="goal-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                                                            <stop offset="0%" stopColor="#3e622b" />
                                                            <stop offset="100%" stopColor="#8ac33f" />
                                                        </linearGradient>
                                                    </defs>
                                                    <circle cx="40" cy="40" r="34" fill="none" stroke="#e8f5e9" strokeWidth="7" />
                                                    <circle
                                                        cx="40" cy="40" r="34" fill="none"
                                                        stroke="url(#goal-ring-grad)" strokeWidth="7"
                                                        strokeLinecap="round"
                                                        strokeDasharray={`${Math.round(213.6 * ((goalTickets.percentageCompleted ?? 0) / 100))} 213.6`}
                                                        style={{ transform: 'rotate(-90deg)', transformOrigin: '40px 40px', transition: 'stroke-dasharray 1s cubic-bezier(0.34,1.56,0.64,1)' }}
                                                    />
                                                </svg>
                                                <div className="cd-goal-ring-center">
                                                    <span className="cd-goal-tickets-value" style={{ fontSize: '24px', fontWeight: '700', color: '#1a2332', lineHeight: 1 }}>
                                                        {dashLoading ? "…" : (goalTickets.current ?? tasks.resolvedTicketsCount ?? 0)}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="cd-goal-tickets-footer">
                                            <p className="cd-goal-note"><span className="cd-note-badge">{tasks.resolvedTicketsCount ?? 0}</span> Resolved</p>
                                            <span className="cd-goal-tickets-pct">{goalTickets.percentageCompleted ?? 0}% completed</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Call Performance Card */}
                                <div className="cd-stat-card cd-call-stats-card" style={{ flex: 1 }}>
                                    <div className="cd-stat-card-header">
                                        <p className="cd-stat-title">Call Performance</p>
                                    </div>
                                    <div className="cd-call-grid">
                                        <div className="cd-call-box cd-call-box-green">
                                            <span className="cd-call-box-label">Answered</span>
                                            <strong className="cd-call-box-value">{callStats.answeredCalls || 0}</strong>
                                        </div>
                                        <div className="cd-call-box cd-call-box-blue">
                                            <span className="cd-call-box-label">Total Calls</span>
                                            <strong className="cd-call-box-value">{callStats.totalCalls || 0}</strong>
                                        </div>
                                        <div className="cd-call-box cd-call-box-red">
                                            <span className="cd-call-box-label">Missed</span>
                                            <strong className="cd-call-box-value">{callStats.missedCalls || 0}</strong>
                                        </div>
                                        <div className="cd-call-box cd-call-box-gold">
                                            <span className="cd-call-box-label">Avg. Duration</span>
                                            <strong className="cd-call-box-value" style={{ fontSize: '14px' }}>
                                                {callStats.avgDurationString || "0s"}
                                            </strong>
                                        </div>
                                    </div>
                                    {(callStats.totalCalls ?? 0) > 0 && (
                                        <div className="cd-call-answer-rate">
                                            <div className="cd-call-answer-rate-row">
                                                <span className="cd-call-answer-rate-label">Answer Rate</span>
                                                <strong className="cd-call-answer-rate-pct">
                                                    {Math.round(((callStats.answeredCalls || 0) / callStats.totalCalls) * 100)}%
                                                </strong>
                                            </div>
                                            <div className="cd-call-answer-bar-track">
                                                <div
                                                    className="cd-call-answer-bar-fill"
                                                    style={{ width: `${Math.round(((callStats.answeredCalls || 0) / callStats.totalCalls) * 100)}%` }}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Sub-split: Feedback & CSAT */}
                                <div className="cd-bento-stack">
                                    <div className="cd-feedback-card">
                                        <div className="cd-feedback-header">
                                            <p className="cd-feedback-title">Avg. Feedback</p>
                                        </div>
                                        {dashLoading ? (
                                            <div className="cd-stat-skeleton" style={{ height: 28, width: '60%', margin: '4px 0' }} />
                                        ) : avgFeedback ? (
                                            <p className="cd-feedback-rating-text">{avgFeedback} <span className="cd-feedback-max">/ 5</span></p>
                                        ) : (
                                            <p className="cd-feedback-rating-text"><span className="cd-empty-dash">—</span></p>
                                        )}
                                        <div className="cd-stars">
                                            <svg width="0" height="0" style={{ position: "absolute" }}>
                                                <defs>
                                                    <linearGradient id="star-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                                                        <stop offset="0%" stopColor="#0a2a16" />
                                                        <stop offset="100%" stopColor="#8ac33f" />
                                                    </linearGradient>
                                                </defs>
                                            </svg>
                                            {[1, 2, 3, 4, 5].map((s) => {
                                                const rating = avgFeedback || 0;
                                                if (!rating) return <StarIcon key={s} className="cd-star cd-star-empty" />;
                                                if (s <= Math.floor(rating)) return <StarSolid key={s} className="cd-star" style={{ fill: "url(#star-grad)" }} />;
                                                if (s === Math.ceil(rating) && rating % 1 !== 0) return (
                                                    <div key={s} className="cd-star-half-wrap">
                                                        <StarIcon className="cd-star cd-star-empty" style={{ position: "absolute", zIndex: 2 }} />
                                                        <div style={{ width: `${(rating % 1) * 100}%`, overflow: "hidden", position: "absolute", left: 0, top: 0, bottom: 0, zIndex: 1 }}>
                                                            <StarSolid className="cd-star" style={{ fill: "url(#star-grad)", position: "absolute", left: 0 }} />
                                                        </div>
                                                    </div>
                                                );
                                                return <StarIcon key={s} className="cd-star cd-star-empty" />;
                                            })}
                                        </div>
                                    </div>

                                    <div className="cd-cast-card">
                                        <div className="cd-cast-header">
                                            <p className="cd-cast-title">CSAT Status</p>
                                        </div>
                                        <div className="cd-cast-body">
                                            {(!dashLoading && csatScore === 0) ? (
                                                <div className="cd-cast-empty">
                                                    <span className="cd-empty-dash cd-empty-dash--lg">—</span>
                                                    <p style={{ fontSize: 10, color: '#aaa', marginTop: 4 }}>No CSAT data yet</p>
                                                </div>
                                            ) : (
                                                <div className="cd-cast-chart-wrap" style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', marginTop: '16px' }}>
                                                    <svg viewBox="0 0 120 120" className="cd-cast-svg" style={{ width: 80, height: 80 }}>
                                                        <circle cx="60" cy="60" r="46" fill="none" stroke="#e6e9ed" strokeWidth="10" />
                                                        <circle cx="60" cy="60" r="46" fill="none" stroke="#137c9f" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${Math.round(289 * (csatScore / 100))} 289`} style={{ transform: 'rotate(-90deg)', transformOrigin: '60px 60px' }} />
                                                        <circle cx="60" cy="60" r="46" fill="none" stroke="#042835" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${Math.round(289 * (csatScore / 100) * 0.6)} 289`} style={{ transform: 'rotate(-90deg)', transformOrigin: '60px 60px' }} />
                                                    </svg>
                                                    <div className="cd-cast-chart-info" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                                                        <p className="cd-cast-chart-val" style={{ fontSize: '20px', fontWeight: '700', color: '#1a2332', lineHeight: 1 }}>{csatScore}%</p>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </>}

                </main>
            </div>

        </div>
    );
}

export default NatiqDashboard;
