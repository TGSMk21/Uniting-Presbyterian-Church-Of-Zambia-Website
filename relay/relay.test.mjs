import assert from "node:assert/strict";
import http from "node:http";
import { describe, it } from "node:test";

import {
  buildFfmpegArgs,
  buildTeeSpec,
  createRelayApp,
  isAllowedTargetUrl,
} from "./server.mjs";

const YT_URL = "rtmps://a.rtmps.youtube.com/live2/yt-key-123";
const FB_URL = "rtmps://live-api-s.facebook.com:443/rtmp/fb-key-456";

async function withServer(options, fn) {
  const app = createRelayApp(options);
  const server = http.createServer((req, res) => {
    app.handler(req, res).catch((err) => {
      res.writeHead(500);
      res.end(err.message);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn({ baseUrl, app });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe("target URL allowlist", () => {
  it("allows YouTube and Facebook RTMP/RTMPS endpoints", () => {
    assert.equal(isAllowedTargetUrl(YT_URL), true);
    assert.equal(isAllowedTargetUrl(FB_URL), true);
    assert.equal(isAllowedTargetUrl("rtmp://a.rtmp.youtube.com/live2/abc"), true);
    assert.equal(isAllowedTargetUrl("rtmps://live-upload.fbcdn.net:443/rtmp/xyz"), true);
  });

  it("rejects private hosts, HTTP URLs, lookalike domains, and unsafe characters", () => {
    const bad = [
      "http://169.254.169.254/latest/meta-data",
      "rtmp://127.0.0.1:1935/live/loop",
      "rtmps://evil-youtube.com/live/abc",
      "rtmps://youtube.com.evil.org/live/abc",
      "rtmps://a.rtmps.youtube.com/live2/key|exec",
      "rtmps://a.rtmps.youtube.com/live2/key with space",
      "rtmps://a.rtmps.youtube.com/live2/key[0]",
      "",
      null,
    ];
    for (const url of bad) {
      assert.equal(isAllowedTargetUrl(url), false, `expected reject for ${String(url)}`);
    }
  });
});

describe("FFmpeg arguments", () => {
  it("builds tee spec with onfail=ignore and -c copy", () => {
    const targets = [
      { name: "youtube", url: YT_URL },
      { name: "facebook", url: FB_URL },
    ];
    assert.equal(
      buildTeeSpec(targets),
      `[f=flv:onfail=ignore]${YT_URL}|[f=flv:onfail=ignore]${FB_URL}`,
    );
    const args = buildFfmpegArgs("rtmp://127.0.0.1:1935/live/abc", targets);
    assert.ok(args.includes("-c"));
    assert.ok(args.includes("copy"));
    assert.equal(args[args.indexOf("-f") + 1], "tee");
  });
});

describe("relay HTTP API", () => {
  it("requires valid Bearer token for session endpoints", async () => {
    await withServer({ token: "secret-1", mediaMtx: { addPath: async () => {}, removePath: async () => {} } }, async ({ baseUrl }) => {
      const noAuth = await fetch(`${baseUrl}/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: "upcz-alpha-1", targets: [{ name: "youtube", url: YT_URL }] }),
      });
      assert.equal(noAuth.status, 401);

      const wrongAuth = await fetch(`${baseUrl}/sessions/upcz-alpha-1`, {
        method: "DELETE",
        headers: { Authorization: "Bearer wrong" },
      });
      assert.equal(wrongAuth.status, 401);
    });
  });

  it("creates session, starts fan-out on ready hook, resumes idempotently, and cleans up on delete", async () => {
    const added = [];
    const removed = [];
    const spawned = [];
    const killed = [];
    let clock = 1_000_000;

    const fakeMediaMtx = {
      addPath: async (p) => added.push(p),
      removePath: async (p) => removed.push(p),
    };
    const fakeSpawn = (inputUrl, targets) => {
      const proc = {
        inputUrl,
        targets,
        kill: (sig) => killed.push({ inputUrl, sig }),
        on: () => {},
      };
      spawned.push(proc);
      return proc;
    };

    await withServer(
      {
        token: "secret-1",
        publicRtmpUrl: "rtmp://live.upcz.org:1935/live",
        internalSecret: "hook-secret",
        mediaMtx: fakeMediaMtx,
        spawnFfmpeg: fakeSpawn,
        now: () => clock,
        sessionTtlMs: 60_000,
      },
      async ({ baseUrl }) => {
        // 1. Create session
        const createRes = await fetch(`${baseUrl}/sessions`, {
          method: "POST",
          headers: {
            Authorization: "Bearer secret-1",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            session_id: "upcz-alpha-1",
            targets: [
              { name: "youtube", url: YT_URL },
              { name: "facebook", url: FB_URL },
            ],
          }),
        });
        assert.equal(createRes.status, 201);
        const created = await createRes.json();
        assert.equal(created.session_id, "upcz-alpha-1");
        assert.ok(created.ingest_url.startsWith("rtmp://live.upcz.org:1935/live/"));
        assert.equal(added.length, 1);

        // 2. Health leaks no keys
        const health = await (await fetch(`${baseUrl}/health`)).json();
        assert.deepEqual(health, { ok: true, sessions: 1 });
        assert.ok(!JSON.stringify(health).includes("yt-key-123"));

        // 3. Internal ready hook requires secret, then spawns ffmpeg
        const badHook = await fetch(`${baseUrl}/internal/ready?path=${encodeURIComponent(added[0])}`, {
          method: "POST",
        });
        assert.equal(badHook.status, 403);

        const goodHook = await fetch(`${baseUrl}/internal/ready?path=${encodeURIComponent(added[0])}`, {
          method: "POST",
          headers: { "x-relay-internal": "hook-secret" },
        });
        assert.equal(goodHook.status, 200);
        assert.equal(spawned.length, 1);
        assert.equal(spawned[0].targets.length, 2);

        // 4. Idempotent resume returns same ingest_url
        const resumeRes = await fetch(`${baseUrl}/sessions`, {
          method: "POST",
          headers: {
            Authorization: "Bearer secret-1",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            session_id: "upcz-alpha-1",
            targets: [
              { name: "youtube", url: YT_URL },
              { name: "facebook", url: FB_URL },
            ],
          }),
        });
        assert.equal(resumeRes.status, 200);
        const resumed = await resumeRes.json();
        assert.equal(resumed.ingest_url, created.ingest_url);

        // 5. Delete stops ffmpeg and removes path from MediaMTX
        const delRes = await fetch(`${baseUrl}/sessions/upcz-alpha-1`, {
          method: "DELETE",
          headers: { Authorization: "Bearer secret-1" },
        });
        assert.equal(delRes.status, 204);
        assert.equal(removed.length, 1);
        assert.ok(killed.length >= 1);

        const healthAfter = await (await fetch(`${baseUrl}/health`)).json();
        assert.deepEqual(healthAfter, { ok: true, sessions: 0 });
      },
    );
  });

  it("rejects disallowed target URLs and prunes expired sessions", async () => {
    let clock = 1_000_000;
    const removed = [];
    await withServer(
      {
        token: "secret-1",
        mediaMtx: { addPath: async () => {}, removePath: async (p) => removed.push(p) },
        now: () => clock,
        sessionTtlMs: 1000,
      },
      async ({ baseUrl }) => {
        const badTarget = await fetch(`${baseUrl}/sessions`, {
          method: "POST",
          headers: { Authorization: "Bearer secret-1", "Content-Type": "application/json" },
          body: JSON.stringify({
            session_id: "upcz-bad-1",
            targets: [{ name: "evil", url: "rtmp://10.0.0.1/live/steal" }],
          }),
        });
        assert.equal(badTarget.status, 400);

        const ok = await fetch(`${baseUrl}/sessions`, {
          method: "POST",
          headers: { Authorization: "Bearer secret-1", "Content-Type": "application/json" },
          body: JSON.stringify({
            session_id: "upcz-exp-1",
            targets: [{ name: "youtube", url: YT_URL }],
          }),
        });
        assert.equal(ok.status, 201);

        clock += 5000;
        const health = await (await fetch(`${baseUrl}/health`)).json();
        assert.deepEqual(health, { ok: true, sessions: 0 });
        assert.equal(removed.length, 1);
      },
    );
  });
});
