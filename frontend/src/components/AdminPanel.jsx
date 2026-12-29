import { useState } from 'react';
import { ShieldCheck, Trash2, Save } from 'lucide-react';

const STATUSES = ['Reported', 'Community Verified', 'In Progress', 'Resolved'];

export default function AdminPanel({ issues, onUpdate, onDelete }) {
  const [drafts, setDrafts] = useState({});
  const [savingId, setSavingId] = useState(null);

  function getDraft(issue) {
    return drafts[issue.id] || { status: issue.status, officialNote: issue.officialNote || '' };
  }

  function updateDraft(id, field, value, issue) {
    const current = getDraft(issue);
    setDrafts({ ...drafts, [id]: { ...current, [field]: value } });
  }

  async function handleSave(issue) {
    setSavingId(issue.id);
    try {
      const draft = getDraft(issue);
      await onUpdate(issue.id, draft);
    } finally {
      setSavingId(null);
    }
  }

  return (
    <section className="admin-section">
      <div className="admin-banner">
        <ShieldCheck size={22} />
        <div>
          <h2>Civic Authority Resolution Console</h2>
          <p>Update official resolution statuses and publish transparent audit notes to residents.</p>
        </div>
      </div>

      <div className="admin-list">
        {issues.map((issue) => {
          const draft = getDraft(issue);
          return (
            <div key={issue.id} className="admin-card">
              <div className="admin-card-top">
                <div>
                  <span className="badge-ward">{issue.ward}</span>
                  <h4>{issue.title}</h4>
                  <p className="muted">{issue.landmark} • {issue.upvotes} corroborations • Urgency {issue.urgencyScore}/100</p>
                </div>
                <button className="btn-danger" onClick={() => onDelete(issue.id)} title="Delete report">
                  <Trash2 size={16} />
                </button>
              </div>

              <div className="admin-controls">
                <select
                  value={draft.status}
                  onChange={(e) => updateDraft(issue.id, 'status', e.target.value, issue)}
                >
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>

                <input
                  placeholder="Add official action note for citizens..."
                  value={draft.officialNote}
                  onChange={(e) => updateDraft(issue.id, 'officialNote', e.target.value, issue)}
                />

                <button
                  className="btn-primary"
                  disabled={savingId === issue.id}
                  onClick={() => handleSave(issue)}
                >
                  <Save size={15} /> {savingId === issue.id ? 'Saving...' : 'Publish Update'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
