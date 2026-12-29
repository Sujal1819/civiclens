import { useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';

const WARDS = [
  'Ward 14 — Vishrambag',
  'Ward 08 — Kupwad',
  'Ward 21 — Miraj Central',
  'Ward 11 — Shivajinagar',
  'Ward 05 — Sangli Station',
];

const CATEGORIES = [
  'Roads & Potholes',
  'Streetlights',
  'Drainage & Water',
  'Sanitation & Waste',
  'Traffic & Safety',
];

export default function ReportModal({ isOpen, onClose, onSubmit }) {
  const [form, setForm] = useState({
    title: '',
    category: CATEGORIES[0],
    ward: WARDS[0],
    landmark: '',
    severity: 'High',
    description: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await onSubmit(form);
      setForm({
        title: '',
        category: CATEGORIES[0],
        ward: WARDS[0],
        landmark: '',
        severity: 'High',
        description: '',
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3><AlertTriangle size={18} /> Report a Local Civic Issue</h3>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="form-grid">
          <label>
            Issue Headline *
            <input
              required
              placeholder="e.g., Broken water pipeline leaking onto main road"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </label>

          <div className="two-col">
            <label>
              Category *
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>

            <label>
              Ward / Zone *
              <select value={form.ward} onChange={(e) => setForm({ ...form, ward: e.target.value })}>
                {WARDS.map((w) => <option key={w} value={w}>{w}</option>)}
              </select>
            </label>
          </div>

          <div className="two-col">
            <label>
              Exact Landmark *
              <input
                required
                placeholder="e.g., Near Vishrambag Railway Crossing"
                value={form.landmark}
                onChange={(e) => setForm({ ...form, landmark: e.target.value })}
              />
            </label>

            <label>
              Severity Level
              <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })}>
                <option value="Critical">Critical (Immediate Hazard)</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </label>
          </div>

          <label>
            Details & Commuter Impact
            <textarea
              rows="3"
              placeholder="Describe how long this has persisted and who is affected..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </label>

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
