import express from "express";
import mongoose from "mongoose";
import { adminEvents } from "../utils/adminEvents.js";

const router = express.Router();

// Simple SSE endpoint for admin UI to receive events
router.get("/stream", (req, res) => {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
  });
  res.flushHeaders?.();

  const send = (type, payload) => {
    try {
      res.write(`event: ${type}\n`);
      res.write(`data: ${JSON.stringify(payload || {})}\n\n`);
    } catch {}
  };

  // initial ping
  send("ping", { ok: true, ts: Date.now() });
  const pingIv = setInterval(() => send("ping", { ts: Date.now() }), 30000);

  // forward app-level admin events
  const onUserChanged = (payload) => send("user_changed", payload);
  adminEvents.on("user_changed", onUserChanged);

  req.on("close", () => {
    clearInterval(pingIv);
    adminEvents.off?.("user_changed", onUserChanged);
    try { res.end(); } catch {}
  });
});

// Set up a Mongo change stream only when a connection is active
(function setupChangeStreamOnce() {
  const startStream = () => {
    try {
      if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) return;
      const col = mongoose.connection.db.collection("users");
      const changeStream = col.watch([], { fullDocument: "updateLookup" });
      changeStream.on("change", (event) => {
        if (["insert", "update", "replace", "delete"].includes(event.operationType)) {
          adminEvents.emit("user_changed", { op: event.operationType, t: Date.now() });
        }
      });
      // Only set up once
      mongoose.connection.off?.("connected", startStream);
    } catch (e) {
      console.error("Change stream not active:", e?.message || e);
    }
  };
  if (mongoose.connection.readyState === 1) startStream();
  mongoose.connection.on?.("connected", startStream);
})();

export default router;
