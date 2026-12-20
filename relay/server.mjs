/**
 * Lightweight RTMP/RTMPS relay control server for UPCZ Go Live.
 *
 * Accepts one stream from the phone (via MediaMTX) and fans it out with FFmpeg `-c copy`
 * (no re-encoding) to YouTube and Facebook at the same time.
 *
 * Endpoints:
 *   GET    /health           -> {"ok": true, "sessions": <count>}
 *   POST   /sessions         -> Bearer LIVE_RELAY_TOKEN; creates/updates a session and returns ingest_url
 *   DELETE /sessions/:id     -> Bearer LIVE_RELAY_TOKEN; stops FFmpeg and revokes the stream key
 *   POST   /internal/ready   -> localhost + internal secret; invoked by MediaMTX runOnReady
 *   POST   /internal/stopped -> localhost + internal secret; invoked by MediaMTX runOnNotReady
 *
 * Zero external npm dependencies (Node 22 built-ins only). Stream keys are never logged.
 */
import crypto from "node:crypto";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ALLOWED_HOST_SUFFIXES = [
  "youtube.com",
  "facebook.com",
  "fbcdn.net",
];

const UNSAFE_URL_CHARS = /[\s"'\\|\[\]\x00-\x1f\x7f]/;
const SESSION_ID_RE = /^[a-zA-Z0-9._-]{3,80}$/;

/**
 * Validate a target RTMP/RTMPS URL against strict host and character allowlists.
 * Prevents SSRF to internal networks and prevents FFmpeg tee muxer delimiter injection.
 */
export function isAllowedTargetUrl(raw) {
  if (typeof raw !== "string" || !raw || UNSAFE_URL_CHARS.test(raw)) {
    return false;
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== "rtmp:" && parsed.protocol !== "rtmps:") {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (!host) return false;
  return ALLOWED_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  );
}

/**
 * Build FFmpeg tee muxer spec. `onfail=ignore` ensures one platform dropping does not
 * interrupt the other platform's live stream.
 */
export function buildTeeSpec(targets) {
  return targets.map((t) => `[f=flv:onfail=ignore]${t.url}`).join("|");
}

/**
 * Build FFmpeg argv array (always executed with shell: false).
 */
export function buildFfmpegArgs(inputUrl, targets) {
  return [
    "-hide_banner",
    "-loglevel",
    "warning",
    "-i",
    inputUrl,
    "-map",
    "0:v?",
    "-map",
    "0:a?",
    "-c",
    "copy",
    "-f",
    "tee",
    buildTeeSpec(targets),
  ];
}

export function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function readJsonBody(req, limitBytes = 16 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(Object.assign(new Error("Body too large"), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error("Invalid JSON"), { statusCode: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

/**
 * Default MediaMTX v3 HTTP control client (localhost only).
 */
export function createMediaMtxClient(apiUrl = "http://127.0.0.1:9997") {
  const base = apiUrl.replace(/\/+$/, "");
  return {
    async addPath(pathName) {
      const res = await fetch(`${base}/v3/config/paths/add/${pathName}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "publisher" }),
      });
      if (!res.ok && res.status !== 400) {
        throw new Error(`MediaMTX addPath failed with ${res.status}`);
      }
    },
    async removePath(pathName) {
      try {
        await fetch(`${base}/v3/config/paths/delete/${pathName}`, {
          method: "DELETE",
        });
      } catch {
        // Best-effort cleanup when MediaMTX is restarting.
      }
    },
  };
}

function defaultSpawnFfmpeg(inputUrl, targets) {
  const args = buildFfmpegArgs(inputUrl, targets);
  return spawn("ffmpeg", args, {
    stdio: ["ignore", "ignore", "pipe"],
    shell: false,
  });
}

export function createRelayApp(options = {}) {
  const token = options.token ?? process.env.LIVE_RELAY_TOKEN ?? "";
  const publicRtmpUrl = (options.publicRtmpUrl ?? process.env.PUBLIC_RTMP_URL ?? "rtmp://127.0.0.1:1935/live").replace(/\/+$/, "");
  const localRtmpBase = (options.localRtmpBase ?? process.env.MEDIAMTX_RTMP_LOCAL ?? "rtmp://127.0.0.1:1935").replace(/\/+$/, "");
  const sessionTtlMs = options.sessionTtlMs ?? Number(process.env.SESSION_TTL_MS || 6 * 60 * 60 * 1000);
  const internalSecret = options.internalSecret ?? process.env.INTERNAL_HOOK_SECRET ?? crypto.randomBytes(24).toString("hex");
  const mediaMtx = options.mediaMtx ?? createMediaMtxClient(process.env.MEDIAMTX_API_URL);
  const spawnFfmpeg = options.spawnFfmpeg ?? defaultSpawnFfmpeg;
  const nowFn = options.now ?? (() => Date.now());

  // sessionId -> { id, streamKey, pathName, targets, createdAt, updatedAt, proc }
  const sessions = new Map();
  // pathName -> sessionId
  const byPath = new Map();

  function stopProcess(session) {
    const proc = session?.proc;
    if (!proc) return;
    session.proc = null;
    try {
      proc.kill("SIGTERM");
    } catch {
      // Already exited.
    }
  }

  async function destroySession(sessionId) {
    const session = sessions.get(sessionId);
    if (!session) return false;
    stopProcess(session);
    sessions.delete(sessionId);
    byPath.delete(session.pathName);
    await mediaMtx.removePath(session.pathName);
    return true;
  }

  async function pruneExpired() {
    const cutoff = nowFn() - sessionTtlMs;
    const expired = [];
    for (const [id, s] of sessions.entries()) {
      if (s.updatedAt < cutoff) expired.push(id);
    }
    for (const id of expired) {
      await destroySession(id);
    }
  }

  function startFanOut(pathName) {
    const sessionId = byPath.get(pathName);
    if (!sessionId) return false;
    const session = sessions.get(sessionId);
    if (!session) return false;
    stopProcess(session);
    const inputUrl = `${localRtmpBase}/${pathName}`;
    const proc = spawnFfmpeg(inputUrl, session.targets);
    session.proc = proc;
    session.updatedAt = nowFn();
    if (proc && typeof proc.on === "function") {
      proc.on("exit", () => {
        if (session.proc === proc) session.proc = null;
      });
    }
    return true;
  }

  function stopFanOut(pathName) {
    const sessionId = byPath.get(pathName);
    if (!sessionId) return false;
    const session = sessions.get(sessionId);
    if (!session) return false;
    stopProcess(session);
    return true;
  }

  function checkBearer(req) {
    if (!token) return false;
    const auth = req.headers.authorization || "";
    if (!auth.startsWith("Bearer ")) return false;
    return constantTimeEqual(auth.slice(7), token);
  }

  function checkInternal(req) {
    const provided = req.headers["x-relay-internal"] || "";
    return constantTimeEqual(String(provided), internalSecret);
  }

  async function handler(req, res) {
    const parsedUrl = new URL(req.url || "/", "http://localhost");
    const pathname = parsedUrl.pathname;

    if (req.method === "GET" && pathname === "/health") {
      await pruneExpired();
      return sendJson(res, 200, { ok: true, sessions: sessions.size });
    }

    if (req.method === "POST" && pathname === "/internal/ready") {
      if (!checkInternal(req)) return sendJson(res, 403, { error: "forbidden" });
      const pathName = parsedUrl.searchParams.get("path") || "";
      const started = startFanOut(pathName);
      return sendJson(res, started ? 200 : 404, { ok: started });
    }

    if (req.method === "POST" && pathname === "/internal/stopped") {
      if (!checkInternal(req)) return sendJson(res, 403, { error: "forbidden" });
      const pathName = parsedUrl.searchParams.get("path") || "";
      stopFanOut(pathName);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === "/sessions" && req.method === "POST") {
      if (!checkBearer(req)) return sendJson(res, 401, { error: "unauthorized" });
      await pruneExpired();
      let body;
      try {
        body = await readJsonBody(req);
      } catch (err) {
        return sendJson(res, err.statusCode || 400, { error: err.message });
      }
      const sessionId = String(body.session_id || "").trim();
      if (!SESSION_ID_RE.test(sessionId)) {
        return sendJson(res, 400, { error: "invalid_session_id" });
      }
      const rawTargets = Array.isArray(body.targets) ? body.targets : [];
      if (rawTargets.length === 0 || rawTargets.length > 4) {
        return sendJson(res, 400, { error: "invalid_targets" });
      }
      const targets = [];
      for (const item of rawTargets) {
        const url = typeof item?.url === "string" ? item.url.trim() : "";
        const name = typeof item?.name === "string" ? item.name.trim().slice(0, 32) : "target";
        if (!isAllowedTargetUrl(url)) {
          return sendJson(res, 400, { error: "disallowed_target_url" });
        }
        targets.push({ name, url });
      }

      const existing = sessions.get(sessionId);
      const now = nowFn();
      if (existing) {
        // Idempotent update on resume: refresh targets, keep or restart stream cleanly.
        existing.targets = targets;
        existing.updatedAt = now;
        if (existing.proc) {
          startFanOut(existing.pathName);
        }
        return sendJson(res, 200, {
          session_id: sessionId,
          ingest_url: `${publicRtmpUrl}/${existing.streamKey}`,
        });
      }

      const streamKey = crypto.randomBytes(18).toString("base64url");
      const pathName = `live/${streamKey}`;
      try {
        await mediaMtx.addPath(pathName);
      } catch {
        return sendJson(res, 502, { error: "mediamtx_unavailable" });
      }
      sessions.set(sessionId, {
        id: sessionId,
        streamKey,
        pathName,
        targets,
        createdAt: now,
        updatedAt: now,
        proc: null,
      });
      byPath.set(pathName, sessionId);
      return sendJson(res, 201, {
        session_id: sessionId,
        ingest_url: `${publicRtmpUrl}/${streamKey}`,
      });
    }

    if (pathname.startsWith("/sessions/") && req.method === "DELETE") {
      if (!checkBearer(req)) return sendJson(res, 401, { error: "unauthorized" });
      const sessionId = decodeURIComponent(pathname.slice("/sessions/".length));
      if (!SESSION_ID_RE.test(sessionId)) {
        return sendJson(res, 400, { error: "invalid_session_id" });
      }
      await destroySession(sessionId);
      res.writeHead(204, { "Cache-Control": "no-store" });
      return res.end();
    }

    return sendJson(res, 404, { error: "not_found" });
  }

  return {
    handler,
    sessions,
    internalSecret,
    pruneExpired,
    destroySession,
  };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  if (!process.env.LIVE_RELAY_TOKEN) {
    console.error("LIVE_RELAY_TOKEN must be set before starting the relay server.");
    process.exit(1);
  }
  const app = createRelayApp();
  const port = Number(process.env.PORT || 8080);
  const host = process.env.BIND_HOST || "0.0.0.0";
  const server = http.createServer((req, res) => {
    app.handler(req, res).catch((err) => {
      console.error("Relay request error:", err.message);
      if (!res.headersSent) sendJson(res, 500, { error: "internal_error" });
    });
  });

  const timer = setInterval(() => {
    app.pruneExpired().catch(() => {});
  }, 5 * 60 * 1000);
  timer.unref();

  server.listen(port, host, () => {
    console.log(`UPCZ live relay listening on ${host}:${port}`);
  });
}
