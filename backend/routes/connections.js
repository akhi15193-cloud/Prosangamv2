import express from "express";
import Connection from "../models/Connection.js";
import User from "../models/User.js";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const router = express.Router();

// Local helpers to access the legacy JSON candidate store so that
// connection requests can target existing demo candidates by id/email.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CAND_DB_PATH = path.join(__dirname, "..", "data", "candidates.json");
const LEGACY_CONN_PATH = path.join(__dirname, "..", "data", "connections.json");

function readLegacyConnections() {
  try {
    if (!fs.existsSync(LEGACY_CONN_PATH)) return [];
    const raw = fs.readFileSync(LEGACY_CONN_PATH, "utf8") || "[]";
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error("[connections] failed to read legacy connections.json", e);
    return [];
  }
}

function writeLegacyConnections(conns) {
  try {
    fs.writeFileSync(LEGACY_CONN_PATH, JSON.stringify(conns || [], null, 2));
  } catch (e) {
    console.error("[connections] failed to write legacy connections.json", e);
  }
}


function readCandidates() {
  try {
    if (!fs.existsSync(CAND_DB_PATH)) return [];
    const raw = fs.readFileSync(CAND_DB_PATH, "utf8") || "[]";
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error("[connections] failed to read candidates.json", e);
    return [];
  }
}

/**
 * Ensure that we have a User document for the given identifier.
 *
 * identifier can be:
 *  - a Mongo ObjectId
 *  - an email address
 *  - a legacy candidate id from candidates.json (e.g. "cand-1")
 *  - any other string, which will be turned into a synthetic email
 *
 * This function NEVER throws. It returns either a User document or null
 * if something catastrophic happens (e.g. DB write failure).
 */
async function ensureUserFromIdentifier(identifier, defaultRole = "candidate") {
  try {
    if (!identifier) return null;
    const raw = String(identifier).trim();
    if (!raw) return null;

    // 1) If it's a valid ObjectId and a user exists, use it directly.
    if (mongoose.Types.ObjectId.isValid(raw)) {
      const byId = await User.findById(raw);
      if (byId) return byId;
    }

    let candidateRecord = null;
    let email = null;
    let name = "";

    // 2) If it looks like an email, try to find/create by email.
    if (raw.includes("@")) {
      email = raw.toLowerCase();
      name = raw.split("@")[0];
    } else {
      // 3) Not an email: treat as legacy candidate id first.
      const candidates = readCandidates();
      candidateRecord = candidates.find(
        (c) =>
          String(c.id) === raw ||
          String(c.email || "").toLowerCase() === raw.toLowerCase()
      );

      if (candidateRecord) {
        email = String(candidateRecord.email || "").toLowerCase();
        name = candidateRecord.name || candidateRecord.email || raw;
      } else {
        // 4) Fallback: synthesize an email from the raw id.
        email = `${raw.toLowerCase()}@prosangam.local`;
        name = raw;
      }
    }

    if (!email) return null;

    // 5) Look up existing user by email.
    let user = await User.findOne({ email });
    if (user) return user;

    // 6) Create a minimal user so that the connection flow always works.
    const passwordHash = await bcrypt.hash(
      Math.random().toString(36).slice(2) + Date.now().toString(36),
      10
    );

    user = await User.create({
      name: name || email,
      email,
      passwordHash,
      role: defaultRole,
    });

    return user;
  } catch (e) {
    console.error("[connections] ensureUserFromIdentifier failed", e);
    return null;
  }
}

/**
 * Resolve a user id (Mongo ObjectId string) from query parameters.
 * Accepts ?userId=, ?user= or ?email=. Returns null if the user cannot
 * be resolved.
 */
async function resolveUserId(q) {
  const uid = (q.userId || q.user || q.email || "").trim();
  if (!uid) return null;
  // If it's a valid ObjectId, use it directly
  if (mongoose.Types.ObjectId.isValid(uid)) return uid;
  // Otherwise treat as email and look up the user
  const u = await User.findOne({ email: new RegExp(`^${uid}$`, "i") });
  return u?._id?.toString() || null;
}

// Create connection
router.post("/", async (req, res) => {
  try {
    const { fromId, toId, note = "" } = req.body || {};
    if (!fromId || !toId)
      return res
        .status(400)
        .json({ ok: false, message: "fromId and toId are required" });
    if (fromId === toId)
      return res
        .status(400)
        .json({ ok: false, message: "Cannot connect to self" });

    // Resolve both users even if the identifiers are not raw ObjectIds.
    const fromUser = await ensureUserFromIdentifier(fromId);
    const toUser = await ensureUserFromIdentifier(toId);

    if (!fromUser) {
      return res
        .status(400)
        .json({ ok: false, message: "Invalid requester user" });
    }
    if (!toUser) {
      return res
        .status(400)
        .json({ ok: false, message: "Invalid target user" });
    }

    // Prevent duplicate connections between the same pair (in either direction).
    const existing = await Connection.findOne({
      $or: [
        { fromId: fromUser._id, toId: toUser._id },
        { fromId: toUser._id, toId: fromUser._id },
      ],
    });

    if (existing) {
      if (existing.status === "pending" || existing.status === "accepted") {
        return res.status(409).json({
          ok: false,
          message: "Connection already exists or is pending",
        });
      }
      // If previously rejected, reopen as pending with new requester/target.
      existing.fromId = fromUser._id;
      existing.toId = toUser._id;
      existing.status = "pending";
      existing.note = note || existing.note || "";
      await existing.save();
      return res.json({
        ok: true,
        message: "Connection request re-sent",
        request: existing,
      });
    }

    const doc = await Connection.create({
      fromId: fromUser._id,
      toId: toUser._id,
      note,
    });
    return res.json({
      ok: true,
      message: "Connection request sent",
      request: doc,
    });
  } catch (e) {
    if (e && e.code === 11000)
      return res
        .status(409)
        .json({ ok: false, message: "Connection already exists" });
    console.error("[/api/connections] create error:", e);
    if (e?.name === "CastError")
      return res.status(400).json({ ok: false, message: "Invalid ID format" });
    return res
      .status(500)
      .json({ ok: false, message: "Server error creating connection" });
  }
});

// List connections for a user (?userId=, ?user= or ?email=)
router.get("/", async (req, res) => {
  try {
    const userObjectId = await resolveUserId(req.query || {});
    if (!userObjectId)
      return res
        .status(400)
        .json({ ok: false, message: "Valid user id or email required" });

    const items = await Connection.find({
      $or: [{ fromId: userObjectId }, { toId: userObjectId }],
    }).sort({ createdAt: -1 });

    const ids = new Set(
      items
        .map((c) => [c.fromId?.toString(), c.toId?.toString()])
        .flat()
        .filter(Boolean)
    );

    const users = await User.find({ _id: { $in: Array.from(ids) } });
    const map = new Map(
      users.map((u) => [
        u._id.toString(),
        {
          id: u._id.toString(),
          name: u.name || "",
          email: u.email || "",
          role: u.role || "",
        },
      ])
    );

    const pendingSent = [];
    const pendingReceived = [];
    const accepted = [];

    for (const c of items) {
      const isSender = c.fromId?.toString() === userObjectId;
      const otherId = isSender ? c.toId?.toString() : c.fromId?.toString();
      const other = map.get(otherId) || { id: otherId, name: "", email: "" };
      const entry = {
        id: c._id.toString(),
        ...other,
        status: c.status,
      };

      if (c.status === "accepted") {
        accepted.push(entry);
      } else if (c.status === "pending") {
        if (isSender) pendingSent.push(entry);
        else pendingReceived.push(entry);
      }
    }

    res.json({ ok: true, pendingSent, pendingReceived, accepted });
  } catch (e) {
    console.error("[/api/connections] list error:", e);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

// Update connection status (accept / reject)

router.patch("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { action, otherEmail, userEmail } = req.body || {};
    if (!id) {
      return res
        .status(400)
        .json({ ok: false, message: "Connection id required" });
    }

    const normalized = String(action || "").toLowerCase();
    if (!["accepted", "rejected"].includes(normalized)) {
      return res.status(400).json({
        ok: false,
        message: 'action must be "accepted" or "rejected"',
      });
    }

    // First, try to update by id (happy path for Mongo-backed connections)
    let doc = null;
    try {
      doc = await Connection.findByIdAndUpdate(
        id,
        { status: normalized },
        { new: true }
      );
    } catch (castErr) {
      // Invalid ObjectId or similar: ignore here and fall through to email/legacy logic
      console.warn("[/api/connections] invalid id, falling back to email/legacy", castErr?.message || castErr);
    }

    // If we did not find a document by id, fall back to email-based lookup
    if (!doc && otherEmail && userEmail) {
      try {
        const other = await ensureUserFromIdentifier(otherEmail);
        const me = await ensureUserFromIdentifier(userEmail);
        if (other && me) {
          // Try to find an existing connection between these two users
          doc = await Connection.findOneAndUpdate(
            {
              $or: [
                { fromId: me._id, toId: other._id },
                { fromId: other._id, toId: me._id },
              ],
            },
            { status: normalized },
            { new: true }
          );
          // If nothing existed, create a new accepted/rejected connection record
          if (!doc) {
            doc = await Connection.create({
              fromId: other._id,
              toId: me._id,
              status: normalized,
            });
          }
        }
      } catch (emailErr) {
        console.error("[/api/connections] email-based fallback failed", emailErr);
      }
    }

    // If we *still* do not have a doc, fall back to legacy JSON file
    if (!doc) {
      const legacy = readLegacyConnections();
      const idx = legacy.findIndex((c) => String(c.id) === String(id));
      if (idx >= 0) {
        legacy[idx] = {
          ...legacy[idx],
          status: normalized,
          updatedAt: new Date().toISOString(),
        };
        writeLegacyConnections(legacy);
        return res.json({
          ok: true,
          message: "Updated (legacy connection)",
          connection: legacy[idx],
        });
      }

      return res
        .status(404)
        .json({ ok: false, message: "Connection not found" });
    }

    return res.json({ ok: true, message: "Updated", connection: doc });
  } catch (e) {
    console.error("[/api/connections] respond error:", e);
    return res
      .status(500)
      .json({ ok: false, message: "Server error" });
  }
});

export default router;
