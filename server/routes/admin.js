import express from "express";
import User from "../models/User.js";
import Entry from "../models/Entry.js";
import Activity from "../models/Activity.js";
import auth from "../middleware/auth.js";
import admin from "../middleware/admin.js";
import { getSettings, updateSettings } from "../services/siteSettings.js";
import { deleteEntryCascade, deleteUserCascade } from "../services/cleanup.js";

const router = express.Router();

// All routes require auth + admin role
router.use(auth, admin);

// USERS
router.get("/users", async (req, res) => {
  try {
    const users = await User.find({}).select("-password").lean();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put("/users/:id/role", async (req, res) => {
  try {
    const { role } = req.body;
    if (!["user", "admin"].includes(role)) return res.status(400).json({ error: "Role must be 'user' or 'admin'" });
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true, runValidators: true }).select("-password");
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/users/:id", async (req, res) => {
  try {
    if (req.params.id === req.user.id) return res.status(400).json({ error: "You cannot delete your own admin account" });
    const deleted = await deleteUserCascade(req.params.id);
    if (!deleted) return res.status(404).json({ error: "User not found" });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ENTRIES (all)
router.get("/entries/all", async (req, res) => {
  try {
    const entries = await Entry.find({}).populate("user", "username").sort({ createdAt: -1 }).lean();
    res.json(entries);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put("/entries/:id", async (req, res) => {
  try {
    const { title, rating, review, isPublic } = req.body;
    const entry = await Entry.findByIdAndUpdate(req.params.id, { title, rating, review, isPublic }, { new: true });
    res.json(entry);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/entries/:id", async (req, res) => {
  try {
    await deleteEntryCascade(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// MODERATION (pending flagged posts)
router.get("/moderation/pending", async (req, res) => {
  try {
    const pending = await Entry.find({ isPublic: false, isFlagged: true }).populate("user", "username").lean();
    res.json(pending);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/moderation/:id/approve", async (req, res) => {
  try {
    await Entry.findByIdAndUpdate(req.params.id, { isPublic: true, isFlagged: false });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/moderation/:id/reject", async (req, res) => {
  try {
    await deleteEntryCascade(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SETTINGS
// API keys are never sent to the browser: the page only learns whether each is configured.
function publicSettings() {
  return {
    ...getSettings(),
    omdbConfigured: Boolean(process.env.OMDB_KEY),
    tmdbConfigured: Boolean(process.env.TMDB_KEY),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
  };
}

router.get("/settings", (req, res) => {
  res.json(publicSettings());
});

router.put("/settings", (req, res) => {
  updateSettings(req.body || {});
  res.json(publicSettings());
});

// ACTIVITY LOGS
router.get("/logs", async (req, res) => {
  try {
    const logs = await Activity.find({}).populate("user", "username").sort({ createdAt: -1 }).limit(200).lean();
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// SYSTEM INFO
router.get("/system", (req, res) => {
  res.json({
    nodeVersion: process.version,
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    env: process.env.NODE_ENV
  });
});

export default router;