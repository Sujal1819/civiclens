import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  MapPin,
  ThumbsUp,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  Flame,
  Shield,
  LogOut,
  LogIn,
  History,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './firebase';
import { api } from './api';
import ReportModal from './components/ReportModal';
import AdminPanel from './components/AdminPanel';

const ADMIN_EMAIL = 'mranimator1819@gmail.com';
const CATEGORIES = ['All', 'Roads & Potholes', 'Streetlights', 'Drainage & Water', 'Sanitation & Waste', 'Traffic & Safety'];
const STATUSES = ['All', 'Reported', 'Community Verified', 'In Progress', 'Resolved'];

export default function App() {
  const [user, setUser] = useState(null);
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiOnline, setApiOnline] = useState(false);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState('feed');
  const [category, setCategory] = useState('All');
  const [status, setStatus] = useState('All');
  const [sort, setSort] = useState('urgency');
  const [search, setSearch] = useState('');

  const [reportOpen, setReportOpen] = useState(false);
  const [timelineIssue, setTimelineIssue] = useState(null);

  const isAdmin = user?.email?.toLowerCase() === ADMIN_EMAIL;

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsub();
  }, []);

  async function loadIssues() {
    setLoading(true);
    setError('');
    try {
      await api.health();
      setApiOnline(true);
      const data = await api.getIssues({ category, status, sort, search });
      setIssues(data.issues || []);
    } catch (err) {
      setApiOnline(false);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadIssues();
  }, [category, status, sort, search]);

  async function handleSignIn() {
    try {
      setError('');
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateIssue(form) {
    const created = await api.createIssue(form);
    setIssues((prev) => [created, ...prev]);
  }

  async function handleUpvote(id) {
    if (!user) {
      setError('Please sign in with Google to corroborate local reports.');
      return;
    }
    try {
      const updated = await api.toggleUpvote(id);
      setIssues((prev) => prev.map((item) => (item.id === id ? updated : item)));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAdminUpdate(id, payload) {
    const updated = await api.adminUpdateIssue(id, payload);
    setIssues((prev) => prev.map((item) => (item.id === id ? updated : item)));
  }

  async function handleAdminDelete(id) {
    await api.adminDeleteIssue(id);
    setIssues((prev) => prev.filter((item) => item.id !== id));
  }

  const resolvedCount = issues.filter((i) => i.status === 'Resolved').length;
  const verifiedCount = issues.filter((i) => i.status === 'Community Verified').length;
  return (
    <div className="app-shell">
      <header className="navbar">
        <div className="brand">
          <div className="brand-icon"><MapPin size={20} /></div>
          <div>
            <h1>CivicLens</h1>
            <span>Sangli–Miraj–Kupwad Community Issue & Audit Portal</span>
          </div>
        </div>

        <div className="nav-actions">
          <span className={`pill-status ${apiOnline ? 'online' : 'offline'}`}>
            {apiOnline ? 'API Connected' : 'API Offline'}
          </span>

          <button
            className={`tab-btn ${activeTab === 'feed' ? 'active' : ''}`}
            onClick={() => setActiveTab('feed')}
          >
            Public Feed
          </button>

          {isAdmin && (
            <button
              className={`tab-btn ${activeTab === 'admin' ? 'active' : ''}`}
              onClick={() => setActiveTab('admin')}
            >
              <Shield size={15} /> Authority Console
            </button>
          )}

          {user ? (
            <div className="user-chip">
              <span>{user.displayName || user.email}</span>
              <button className="icon-btn" onClick={() => signOut(auth)} title="Sign out">
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            <button className="btn-secondary" onClick={handleSignIn}>
              <LogIn size={16} /> Sign In with Google
            </button>
          )}
        </div>
      </header>

      <main className="container">
        <section className="hero-bar">
          <div>
            <h2>Transparent Hyperlocal Civic Reporting</h2>
            <p>Residents report neighborhood hazards, verify duplicates together, and track official resolution timelines.</p>
          </div>
          <button
            className="btn-primary"
            onClick={() => (user ? setReportOpen(true) : handleSignIn())}
          >
            <Plus size={18} /> Report Civic Issue
          </button>
        </section>

        <section className="stats-grid">
          <div className="stat-card">
            <span className="stat-label">Active Tracked Issues</span>
            <strong>{issues.length}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Community Verified</span>
            <strong>{verifiedCount}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Resolved by Authority</span>
            <strong>{resolvedCount}</strong>
          </div>
        </section>

        {error && <div className="alert-error">{error}</div>}

        {activeTab === 'admin' && isAdmin ? (
          <AdminPanel issues={issues} onUpdate={handleAdminUpdate} onDelete={handleAdminDelete} />
        ) : (
          <>
            <section className="filter-bar">
              <div className="search-box">
                <Search size={16} />
                <input
                  placeholder="Search by ward, landmark, or issue..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c === 'All' ? 'All Categories' : c}</option>)}
              </select>

              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                {STATUSES.map((s) => <option key={s} value={s}>{s === 'All' ? 'All Statuses' : s}</option>)}
              </select>

              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="urgency">Sort: Highest Urgency Score</option>
                <option value="upvotes">Sort: Most Corroborated</option>
                <option value="newest">Sort: Newest First</option>
              </select>
            </section>

            {loading ? (
              <p className="empty-state">Loading live civic reports from Firestore...</p>
            ) : issues.length === 0 ? (
              <p className="empty-state">No civic issues match your current filter.</p>
            ) : (
              <section className="issues-grid">
                {issues.map((issue) => {
                  const hasVoted = user && Array.isArray(issue.upvotedBy) && issue.upvotedBy.includes(user.uid);
                  return (
                    <article key={issue.id} className="issue-card">
                      <div className="card-top">
                        <span className="badge-ward">{issue.ward}</span>
                        <span className={`badge-status status-${issue.status.toLowerCase().replace(/\s+/g, '-')}`}>
                          {issue.status === 'Resolved' ? <CheckCircle2 size={13} /> : <Clock size={13} />}
                          {issue.status}
                        </span>
                      </div>

                      <h3>{issue.title}</h3>
                      <p className="landmark"><MapPin size={14} /> {issue.landmark}</p>
                      <p className="desc">{issue.description}</p>

                      {issue.officialNote && (
                        <div className="official-note">
                          <strong>Authority Update:</strong> {issue.officialNote}
                        </div>
                      )}

                      <div className="urgency-row">
                        <span><Flame size={14} /> Urgency Score: <strong>{issue.urgencyScore}/100</strong> ({issue.severity})</span>
                        <div className="urgency-track">
                          <div className="urgency-fill" style={{ width: `${issue.urgencyScore}%` }} />
                        </div>
                      </div>

                      <div className="card-footer">
                        <button
                          className={`btn-upvote ${hasVoted ? 'voted' : ''}`}
                          onClick={() => handleUpvote(issue.id)}
                        >
                          <ThumbsUp size={15} /> {hasVoted ? 'Corroborated' : 'Verify Issue'} ({issue.upvotes || 0})
                        </button>

                        <button className="btn-link" onClick={() => setTimelineIssue(issue)}>
                          <History size={15} /> Audit Trail ({issue.timeline?.length || 1})
                        </button>
                      </div>
                    </article>
                  );
                })}
              </section>
            )}
          </>
        )}
      </main>

      <ReportModal isOpen={reportOpen} onClose={() => setReportOpen(false)} onSubmit={handleCreateIssue} />

      {timelineIssue && (
        <div className="modal-backdrop" onClick={() => setTimelineIssue(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3><History size={18} /> Public Transparency Audit Trail</h3>
              <button className="icon-btn" onClick={() => setTimelineIssue(null)}>
                <X size={18} />
              </button>
            </div>

            <p style={{ marginBottom: '1rem', fontWeight: 600 }}>{timelineIssue.title}</p>

            <div className="timeline-list">
              {(timelineIssue.timeline || []).map((entry, idx) => (
                <div key={idx} className="timeline-item">
                  <span className="timeline-dot" />
                  <strong>{entry.status}</strong>
                  <p>{entry.note}</p>
                  <small>{new Date(entry.timestamp).toLocaleString()}</small>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
