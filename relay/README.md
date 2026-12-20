# UPCZ Live Stream Relay

A small RTMP relay server that lets the UPCZ staff app stream a single service to **both YouTube and Facebook at the same time** from one phone, without doubling the phone's mobile data or battery use.

## How it works

1. The phone sends **one** stream to this relay (`rtmp://live.<your-domain>:1935/live/<single-use-key>`).
2. MediaMTX accepts the stream only if the single-use key was registered by the Django backend (`LIVE_RELAY_TOKEN`).
3. FFmpeg copies the video and audio (`-c copy`, zero re-encoding, minimal CPU) out to both YouTube RTMPS and Facebook RTMPS using `tee` with `onfail=ignore`, so if one platform drops, the other keeps streaming.
4. When the service ends, the backend deletes the session, stopping FFmpeg and revoking the stream key immediately.

## 5-minute setup on a small VPS (Ubuntu 24.04, 1 vCPU / 1 GB RAM is plenty)

1. Point a subdomain (for example `live.upcz.org`) to your VPS IP address.
2. Open ports **80**, **443**, and **1935** (TCP) on your VPS firewall.
3. Install Docker and Caddy (for automatic HTTPS on the control API):
   ```bash
   sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2 caddy
   ```
4. Clone this repository (or copy the `relay/` folder) to the VPS, then generate a secret token and start the relay:
   ```bash
   cd relay
   export LIVE_RELAY_TOKEN=$(openssl rand -hex 32)
   echo "LIVE_RELAY_TOKEN=$LIVE_RELAY_TOKEN" > .env
   echo "PUBLIC_RTMP_URL=rtmp://live.upcz.org:1935/live" >> .env
   docker compose up -d --build
   ```
5. Put Caddy in front of port `8080` so Render talks to the relay over HTTPS (`/etc/caddy/Caddyfile`):
   ```caddy
   live.upcz.org {
       reverse_proxy 127.0.0.1:8080
   }
   ```
   Reload Caddy: `sudo systemctl reload caddy`.
6. Check health: `curl https://live.upcz.org/health` should return `{"ok":true,"sessions":0}`.
7. In **Render** (`upcz-backend` -> Environment), add these two variables and redeploy:
   - `LIVE_RELAY_URL=https://live.upcz.org`
   - `LIVE_RELAY_TOKEN=<the token from step 4>`

Once those two variables are set in Render, the **Both** option lights up automatically in the UPCZ mobile app's **Go live** screen for any branch that has both YouTube and Facebook connected.

## Running tests locally

```bash
node --test relay/relay.test.mjs
```
