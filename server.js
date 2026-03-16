const express = require("express");
const path = require("path");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

const conferences = [
  {
    id: "conf-ml-2026",
    title: "International Conference on Machine Learning",
    topic: "Machine Learning",
    location: "Berlin, Germany",
    startDate: "2026-07-12",
    endDate: "2026-07-16",
    summary:
      "A premier gathering of researchers and practitioners advancing the state of the art in machine learning and AI.",
  },
  {
    id: "conf-web-2026",
    title: "Web Technologies & UX Summit",
    topic: "Web, UX, Frontend",
    location: "Toronto, Canada",
    startDate: "2026-09-05",
    endDate: "2026-09-07",
    summary:
      "Exploring modern web architectures, design systems, and inclusive UX for large-scale products.",
  },
  {
    id: "conf-data-2026",
    title: "Data Science & Analytics Conference",
    topic: "Data Science",
    location: "Singapore",
    startDate: "2026-11-01",
    endDate: "2026-11-04",
    summary:
      "Techniques and tools for data-driven decision making across research, industry, and public policy.",
  },
  {
    id: "conf-cs-edu-2026",
    title: "CS Education & Pedagogy Forum",
    topic: "Education",
    location: "Online",
    startDate: "2026-05-20",
    endDate: "2026-05-22",
    summary:
      "Sharing best practices, curricula, and tools for teaching computer science effectively at scale.",
  },
];

const users = [];
const profiles = {};
const registrations = [];
const feedback = [];

app.use(express.static(path.join(__dirname)));

app.get("/api/conferences", (req, res) => {
  const result = conferences.map((conf) => {
    const confFeedback = feedback.filter((fb) => fb.conferenceId === conf.id);
    let avgRating = null;
    if (confFeedback.length) {
      const sum = confFeedback.reduce((acc, fb) => acc + fb.rating, 0);
      avgRating = Math.round((sum / confFeedback.length) * 10) / 10;
    }
    return {
      ...conf,
      avgRating,
      ratingCount: confFeedback.length,
    };
  });
  res.json(result);
});

app.post("/api/auth/register", (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: "Missing required fields" });
  }
  const normalizedEmail = String(email).toLowerCase();
  if (users.some((u) => u.email === normalizedEmail)) {
    return res.status(409).json({ error: "User already exists" });
  }
  const user = { name, email: normalizedEmail, password };
  users.push(user);
  res.status(201).json({ user: { name: user.name, email: user.email } });
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: "Missing email or password" });
  }
  const normalizedEmail = String(email).toLowerCase();
  const user = users.find((u) => u.email === normalizedEmail && u.password === password);
  if (!user) {
    return res.status(401).json({ error: "Invalid credentials" });
  }
  res.json({ user: { name: user.name, email: user.email } });
});

app.get("/api/profile", (req, res) => {
  const email = String(req.query.email || "").toLowerCase();
  if (!email) {
    return res.status(400).json({ error: "Missing email" });
  }
  const profile = profiles[email] || null;
  res.json({ profile });
});

app.post("/api/profile", (req, res) => {
  const { email, name, affiliation, role } = req.body || {};
  if (!email) {
    return res.status(400).json({ error: "Missing email" });
  }
  const normalizedEmail = String(email).toLowerCase();
  profiles[normalizedEmail] = {
    name: name || "",
    affiliation: affiliation || "",
    role: role || "",
  };
  res.json({ profile: profiles[normalizedEmail] });
});

app.get("/api/registrations", (req, res) => {
  const email = String(req.query.email || "").toLowerCase();
  if (!email) {
    return res.status(400).json({ error: "Missing email" });
  }
  const userRegs = registrations.filter((r) => r.email === email);
  res.json({ registrations: userRegs });
});

app.post("/api/registrations/toggle", (req, res) => {
  const { email, conferenceId } = req.body || {};
  if (!email || !conferenceId) {
    return res.status(400).json({ error: "Missing email or conferenceId" });
  }
  const normalizedEmail = String(email).toLowerCase();
  const existingIndex = registrations.findIndex(
    (r) => r.email === normalizedEmail && r.conferenceId === conferenceId
  );
  if (existingIndex >= 0) {
    registrations.splice(existingIndex, 1);
    return res.json({ registered: false });
  }
  registrations.push({
    email: normalizedEmail,
    conferenceId,
    createdAt: new Date().toISOString(),
  });
  res.json({ registered: true });
});

app.get("/api/feedback", (req, res) => {
  const email = req.query.email ? String(req.query.email).toLowerCase() : null;
  if (email) {
    const userFb = feedback.filter((f) => f.email === email);
    return res.json({ feedback: userFb });
  }
  res.json({ feedback });
});

app.post("/api/feedback", (req, res) => {
  const { email, conferenceId, rating, comments } = req.body || {};
  if (!email || !conferenceId || !rating || !comments) {
    return res.status(400).json({ error: "Missing required fields" });
  }
  const normalizedEmail = String(email).toLowerCase();
  const numericRating = Number(rating);
  if (Number.isNaN(numericRating) || numericRating < 1 || numericRating > 5) {
    return res.status(400).json({ error: "Rating must be 1-5" });
  }
  const entry = {
    id: `fb-${Date.now()}`,
    email: normalizedEmail,
    conferenceId,
    rating: numericRating,
    comments,
    createdAt: new Date().toISOString(),
  };
  feedback.push(entry);
  res.status(201).json({ feedback: entry });
});

app.listen(PORT, () => {
  console.log(`Conference web backend running on http://localhost:${PORT}`);
});

