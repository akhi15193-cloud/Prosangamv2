import express from 'express';
import mongoose from 'mongoose';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import User from '../models/User.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Determine the absolute path to the candidates JSON file. We derive the
// directory relative to this file to avoid hard-coding project roots.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CAND_DB_PATH = path.join(__dirname, '..', 'data', 'candidates.json');

// Read candidates from JSON storage. Fallbacks silently to an empty array
// when the file cannot be read or parsed. This helper mirrors the logic
// used in server.js for backwards compatibility.
function readCands() {
  try {
    if (!fs.existsSync(CAND_DB_PATH)) return [];
    const raw = fs.readFileSync(CAND_DB_PATH, 'utf-8') || '[]';
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

const router = express.Router();

/**
 * GET /api/conversations?email=<email>
 * List all conversations that include the given email.
 */
router.get('/conversations', async (req, res) => {
  try {
    const { email, candidateId } = req.query;
    // Build a dynamic OR query based on provided identifiers. At least one
    // identifier must be provided, otherwise return an empty list.
    const clauses = [];
    if (email) {
      const normalized = String(email).trim().toLowerCase();
      if (normalized) clauses.push({ 'participants.email': normalized });
    }
    if (candidateId) {
      const cid = String(candidateId);
      if (cid) clauses.push({ 'participants.candidateId': cid });
    }
    if (clauses.length === 0) {
      // No identifiers: return empty array (or we could require at least email)
      return res.json([]);
    }
    const query = clauses.length === 1 ? clauses[0] : { $or: clauses };
    const convs = await Conversation.find(query)
      .sort({ lastAt: -1 })
      .lean()
      .exec();
    // Explicitly sort by lastAt or updatedAt when undefined
    convs.sort((a, b) => {
      const aTime = a.lastAt ? new Date(a.lastAt).getTime() : new Date(a.updatedAt).getTime();
      const bTime = b.lastAt ? new Date(b.lastAt).getTime() : new Date(b.updatedAt).getTime();
      return bTime - aTime;
    });
    return res.json(convs);
  } catch (err) {
    console.error('[conversations] GET error', err);
    return res.status(500).json({ message: 'Failed to fetch conversations' });
  }
});

/**
 * POST /api/conversations
 * Create a new conversation or return existing one for given participants.
 * Expects body: { participants: [ { email?, candidateId?, role? }, ... ] }
 */
router.post('/conversations', express.json(), async (req, res) => {
  try {
    const { participants } = req.body || {};
    if (!Array.isArray(participants) || participants.length < 2) {
      return res.status(400).json({ message: 'At least two participants are required' });
    }
    // Normalize participants: derive email from candidateId when possible
    const candData = readCands();
    const normParts = [];
    for (const p of participants) {
      const part = { role: p.role || undefined };
      if (p.email) {
        part.email = String(p.email).trim().toLowerCase();
      }
      if (p.candidateId) {
        part.candidateId = String(p.candidateId);
        // Derive email when missing
        if (!part.email) {
          const found = candData.find((c) => String(c.id) === part.candidateId);
          if (found && found.email) {
            part.email = String(found.email).trim().toLowerCase();
          }
        }
      }
      // Only accept participants with at least email or candidateId
      if (part.email || part.candidateId) {
        normParts.push(part);
      }
    }
    // Deduplicate participants by email or candidateId
    const unique = [];
    const seenEmails = new Set();
    const seenCids = new Set();
    for (const p of normParts) {
      if (p.email) {
        if (seenEmails.has(p.email)) continue;
        seenEmails.add(p.email);
      } else if (p.candidateId) {
        if (seenCids.has(p.candidateId)) continue;
        seenCids.add(p.candidateId);
      }
      unique.push(p);
    }
    if (unique.length < 2) {
      return res.status(400).json({ message: 'Not enough valid participants to start conversation' });
    }
    // Determine if a conversation already exists with exactly these emails
    const emails = unique
      .map((p) => p.email)
      .filter(Boolean)
      .sort();
    let existing = null;
    if (emails.length > 0) {
      existing = await Conversation.findOne({
        'participants.email': { $all: emails },
        $expr: { $eq: [ { $size: '$participants' }, emails.length ] },
      }).exec();
    }
    if (existing) {
      return res.json(existing);
    }
    // Determine type based on participant roles
    let type = 'other';
    const roles = unique.map((p) => p.role).filter(Boolean);
    const uniqRoles = Array.from(new Set(roles));
    if (uniqRoles.length === 1 && uniqRoles[0] === 'candidate') {
      type = 'candidate-candidate';
    } else if (uniqRoles.includes('candidate') && uniqRoles.includes('recruiter')) {
      type = 'recruiter-candidate';
    }
    const conv = await Conversation.create({
      participants: unique,
      lastMessage: '',
      lastAt: new Date(),
      type,
    });
    return res.status(201).json(conv);
  } catch (err) {
    console.error('[conversations] POST error', err);
    return res.status(500).json({ message: 'Failed to create conversation' });
  }
});

/**
 * GET /api/conversations/:id/messages
 * Fetch all messages belonging to a conversation.
 */
router.get('/conversations/:id/messages', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid conversation id' });
    }
    const msgs = await Message.find({ conversationId: id })
      .sort({ createdAt: 1 })
      .lean()
      .exec();
    return res.json(msgs);
  } catch (err) {
    console.error('[conversations] GET messages error', err);
    return res.status(500).json({ message: 'Failed to fetch messages' });
  }
});

/**
 * POST /api/conversations/:id/messages
 * Send a new message in a conversation.
 * Expects body: { text: String, fromRole: 'candidate' | 'recruiter', fromEmail: String }
 */
router.post('/conversations/:id/messages', express.json(), async (req, res) => {
  try {
    const { id } = req.params;
    const { text, fromRole, fromEmail } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid conversation id' });
    }
    const body = (text || '').trim();
    const role = fromRole === 'candidate' || fromRole === 'recruiter' ? fromRole : null;
    if (!body || !role) {
      return res.status(400).json({ message: 'text and valid fromRole are required' });
    }
    const conv = await Conversation.findById(id).exec();
    if (!conv) {
      return res.status(404).json({ message: 'Conversation not found' });
    }
    // Determine from and to user references (optional) using email matching
    let fromUser = null;
    let toUser = null;
    const normalizedEmail = (fromEmail || '').trim().toLowerCase();
    if (normalizedEmail) {
      fromUser = await User.findOne({ email: normalizedEmail }).exec();
    }
    // Determine recipient: the other participant with a different email
    let toEmail = null;
    if (normalizedEmail) {
      for (const p of conv.participants) {
        const pEmail = (p.email || '').trim().toLowerCase();
        if (pEmail && pEmail !== normalizedEmail) {
          toEmail = pEmail;
          break;
        }
      }
    }
    if (toEmail) {
      toUser = await User.findOne({ email: toEmail }).exec();
    }
    // Build message document
    const msgData = {
      conversationId: conv._id,
      fromRole: role,
      text: body,
    };
    if (fromUser) msgData.from = fromUser._id;
    if (toUser) msgData.to = toUser._id;
    // Preserve backwards compatibility fields when possible
    if (role === 'candidate') {
      msgData.candidateEmail = normalizedEmail || undefined;
      msgData.recruiterEmail = toEmail || undefined;
    } else if (role === 'recruiter') {
      msgData.recruiterEmail = normalizedEmail || undefined;
      msgData.candidateEmail = toEmail || undefined;
    }
    const created = await Message.create(msgData);
    // Update conversation with last message
    conv.lastMessage = body;
    conv.lastAt = new Date();
    await conv.save();
    return res.status(201).json(created);
  } catch (err) {
    console.error('[conversations] POST message error', err);
    return res.status(500).json({ message: 'Failed to send message' });
  }
});

export default router;