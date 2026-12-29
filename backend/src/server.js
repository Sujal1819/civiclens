require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { db, auth } = require('./firebase');
const { INITIAL_ISSUES } = require('./seedData');

const app = express();
const PORT = process.env.PORT || 5002;

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''));

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/$/, '');
      if (allowedOrigins.includes(normalized)) return callback(null, true);
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  })
);
app.use(express.json());

const ISSUES_COL = 'civic_issues';

// Dynamic Urgency Score algorithm (0 - 100)
function computeUrgencyScore(issue) {
  const severityBase = { Critical: 50, High: 35, Medium: 20, Low: 10 }[issue.severity] || 20;
  const upvoteBoost = Math.min((issue.upvotes || 1) * 2, 35);
  const statusPenalty = issue.status === 'Resolved' ? -60 : 0;
  return Math.max(0, Math.min(100, severityBase + upvoteBoost + statusPenalty));
}

// Seed initial Firestore issues once if empty
async function ensureSeeded() {
  const snap = await db.collection(ISSUES_COL).limit(1).get();
  if (!snap.empty) return;
  const batch = db.batch();
  INITIAL_ISSUES.forEach((item) => {
    const ref = db.collection(ISSUES_COL).doc();
    batch.set(ref, {
      ...item,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  });
  await batch.commit();
}

// Middleware: Verify Firebase ID Token
async function verifyUser(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try {
    req.user = await auth.verifyIdToken(token);
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// Middleware: Verify Admin Email
function verifyAdmin(req, res, next) {
  const admins = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (!req.user?.email || !admins.includes(req.user.email.toLowerCase())) {
    return res.status(403).json({ error: 'Admin authority access required' });
  }
  return next();
}

// 1. Health Check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'CivicLens API', database: 'firestore' });
});

// 2. Get All Issues (with computed Urgency Score & Filters)
app.get('/api/issues', async (req, res) => {
  try {
    await ensureSeeded();
    const { category, status, ward, search, sort } = req.query;
    const snap = await db.collection(ISSUES_COL).get();
    let issues = snap.docs.map((doc) => {
      const data = doc.data();
      return { id: doc.id, ...data, urgencyScore: computeUrgencyScore(data) };
    });

    if (category && category !== 'All') issues = issues.filter((i) => i.category === category);
    if (status && status !== 'All') issues = issues.filter((i) => i.status === status);
    if (ward && ward !== 'All') issues = issues.filter((i) => i.ward === ward);
    if (search) {
      const q = search.toLowerCase();
      issues = issues.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.landmark.toLowerCase().includes(q) ||
          i.ward.toLowerCase().includes(q)
      );
    }

    if (sort === 'upvotes') {
      issues.sort((a, b) => (b.upvotes || 0) - (a.upvotes || 0));
    } else if (sort === 'newest') {
      issues.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    } else {
      issues.sort((a, b) => b.urgencyScore - a.urgencyScore);
    }

    res.json({ count: issues.length, issues });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Report a New Civic Issue (Protected)
app.post('/api/issues', verifyUser, async (req, res) => {
  try {
    const { title, category, ward, landmark, severity, description } = req.body;
    if (!title || !category || !ward || !landmark) {
      return res.status(400).json({ error: 'Title, category, ward, and landmark are required' });
    }

    const now = new Date().toISOString();
    const newIssue = {
      title: title.trim(),
      category,
      ward,
      landmark: landmark.trim(),
      severity: severity || 'Medium',
      description: (description || '').trim(),
      status: 'Reported',
      upvotes: 1,
      upvotedBy: [req.user.uid],
      reporterName: req.user.name || req.user.email.split('@')[0],
      reporterEmail: req.user.email,
      officialNote: '',
      timeline: [{ status: 'Reported', note: 'Issue reported by verified resident.', timestamp: now }],
      createdAt: now,
      updatedAt: now,
    };

    const ref = await db.collection(ISSUES_COL).add(newIssue);
    res.status(201).json({
      id: ref.id,
      ...newIssue,
      urgencyScore: computeUrgencyScore(newIssue),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Community Corroboration Upvote (Auto-promotes to "Community Verified" at >= 5 votes)
app.post('/api/issues/:id/upvote', verifyUser, async (req, res) => {
  try {
    const ref = db.collection(ISSUES_COL).doc(req.params.id);
    const doc = await ref.get();
    if (!doc.exists) return res.status(404).json({ error: 'Issue not found' });

    const data = doc.data();
    const upvotedBy = Array.isArray(data.upvotedBy) ? data.upvotedBy : [];
    const alreadyVoted = upvotedBy.includes(req.user.uid);

    const nextUpvotedBy = alreadyVoted
      ? upvotedBy.filter((uid) => uid !== req.user.uid)
      : [...upvotedBy, req.user.uid];
    const nextUpvotes = Math.max(0, (data.upvotes || 0) + (alreadyVoted ? -1 : 1));

    let nextStatus = data.status;
    const nextTimeline = [...(data.timeline || [])];

    if (!alreadyVoted && data.status === 'Reported' && nextUpvotes >= 5) {
      nextStatus = 'Community Verified';
      nextTimeline.push({
        status: 'Community Verified',
        note: `Automatically verified after reaching ${nextUpvotes} resident corroborations.`,
        timestamp: new Date().toISOString(),
      });
    }

    await ref.update({
      upvotes: nextUpvotes,
      upvotedBy: nextUpvotedBy,
      status: nextStatus,
      timeline: nextTimeline,
      updatedAt: new Date().toISOString(),
    });

    const updated = { id: doc.id, ...data, upvotes: nextUpvotes, upvotedBy: nextUpvotedBy, status: nextStatus, timeline: nextTimeline };
    res.json({ ...updated, urgencyScore: computeUrgencyScore(updated) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Admin Authority Status Update & Audit Note
app.patch('/api/admin/issues/:id', verifyUser, verifyAdmin, async (req, res) => {
  try {
    const { status, officialNote } = req.body;
    const ref = db.collection(ISSUES_COL).doc(req.params.id);
    const doc = await ref.get();
    if (!doc.exists) return res.status(404).json({ error: 'Issue not found' });

    const data = doc.data();
    const nextStatus = status || data.status;
    const nextTimeline = [...(data.timeline || [])];

    if (status && status !== data.status) {
      nextTimeline.push({
        status,
        note: officialNote?.trim() || `Status updated to ${status} by Civic Authority.`,
        timestamp: new Date().toISOString(),
      });
    }

    await ref.update({
      status: nextStatus,
      officialNote: officialNote !== undefined ? officialNote.trim() : data.officialNote,
      timeline: nextTimeline,
      updatedAt: new Date().toISOString(),
    });

    const updated = { id: doc.id, ...data, status: nextStatus, officialNote: officialNote ?? data.officialNote, timeline: nextTimeline };
    res.json({ ...updated, urgencyScore: computeUrgencyScore(updated) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Admin Delete Issue
app.delete('/api/admin/issues/:id', verifyUser, verifyAdmin, async (req, res) => {
  try {
    await db.collection(ISSUES_COL).doc(req.params.id).delete();
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

if (process.env.VERCEL !== '1') {
  app.listen(PORT, () => {
    console.log(`CivicLens API running on http://localhost:${PORT}`);
  });
}

module.exports = app;
