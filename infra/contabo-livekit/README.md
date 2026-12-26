# Soma AI LiveKit Server on Contabo VPS (6 vCPU / 12 GB RAM / 300 Mbit/s)

This folder deploys self-hosted **LiveKit** + **Redis** + **Caddy (auto-HTTPS)** with built-in **TURN** for Kenyan Safaricom/Airtel mobile networks.

## Estimated Capacity on Your Contabo Plan
- **300 Mbit/s port (~32 TB/mo included traffic):** ~250–350 concurrent 360p/audio learners or ~8–12 concurrent 30-student classes at near-zero per-minute video cost.
- **Music Mode & Low-Data 3G Mode:** Handled client-side via `livekit-client` (stereo un-suppressed audio for piano/guitar/voice, and audio-only toggle for 3G learners).

## 5-Minute Ubuntu Setup

### 1. Add DNS A Records
Point both hostnames to your Contabo VPS IPv4 address (DNS only, **not** orange-cloud proxied if using Cloudflare):
- `live.somaai.co.ke` → `<VPS_IP>`
- `turn.somaai.co.ke` → `<VPS_IP>`

### 2. Open Firewall Ports (`ufw`)
```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 7881/tcp
sudo ufw allow 5349/tcp
sudo ufw allow 3478/udp
sudo ufw allow 50000:50200/udp
sudo ufw reload
```

### 3. Install Docker & Copy This Folder
```bash
curl -fsSL https://get.docker.com | sh
sudo mkdir -p /opt/soma-livekit
# Copy docker-compose.yml, livekit.yaml, and Caddyfile into /opt/soma-livekit
cd /opt/soma-livekit
```

### 4. Generate LiveKit API Key & Secret
```bash
openssl rand -hex 12   # -> LIVEKIT_API_KEY
openssl rand -hex 24   # -> LIVEKIT_API_SECRET
```
Edit `livekit.yaml` and replace `YOUR_LIVEKIT_API_KEY` and `YOUR_LIVEKIT_API_SECRET`.

### 5. Start Caddy First (Issues TLS Certs for LiveKit & TURN), Then Start LiveKit
```bash
docker compose up -d caddy redis
# Wait ~15 seconds for Caddy to fetch Let's Encrypt certs into ./caddy_data
docker compose up -d livekit
docker compose logs -f livekit
```

### 6. Wire Secrets Into Supabase Edge Functions
From your local repo directory:
```powershell
npx supabase secrets set LIVEKIT_URL=wss://live.somaai.co.ke LIVEKIT_API_KEY=<YOUR_KEY> LIVEKIT_API_SECRET=<YOUR_SECRET>
```

Once those 3 secrets are set, `supabase/functions/live-classes` immediately switches from `LIVEKIT_PENDING_SETUP` to minting real HS256 LiveKit room tokens — zero frontend redeploy needed.

## Verify Health from Kenya
- Check `curl -I https://live.somaai.co.ke` (should return HTTP 200 OK).
- Run `ping live.somaai.co.ke` from Kenya (target `< 180 ms` and `0%` packet loss).
- Check CPU steal on VPS with `top -bn1 | head -n 5` (target `st < 5%`).
