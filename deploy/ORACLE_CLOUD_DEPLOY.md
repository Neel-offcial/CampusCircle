# Oracle Cloud Always Free Deployment Guide (Zero Cold Starts)

Moving the `server/` API from Render Free to an **Oracle Cloud Always Free** Ubuntu VM (Ampere A1 ARM or AMD Micro) eliminates 20-50s cold-start delays while keeping your Neon PostgreSQL DB, Neon Object Storage, and Cloudflare Workers frontend untouched.

## 1. Provision VM & Open Ports
1. Create an Ubuntu 22.04/24.04 instance (`VM.Standard.E2.1.Micro` x86 or `VM.Standard.A1.Flex` ARM).
2. In **VCN -> Security Lists**, allow inbound TCP `80`, `443` (and `22` for SSH).
3. Inside Ubuntu, open firewall ports:
   ```bash
   sudo ufw allow 22,80,443/tcp
   sudo ufw --force enable
   ```

## 2. Install Node 22, PM2 & Caddy (Automatic HTTPS)
```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs git debian-keyring debian-archive-keyring apt-transport-https
sudo npm install -g pm2

curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt-get update && sudo apt-get install -y caddy
```

## 3. Clone & Start CampusCircle Server
```bash
git clone https://github.com/Neel-offcial/CampusCircle.git
cd CampusCircle/server
npm ci --omit=dev
```

Create `server/.env` with your production values (same keys listed in `render.yaml`: `DATABASE_URL`, `JWT_SECRET`, `CLIENT_URL`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `GEMINI_API_KEY`, `CONFESSION_ADMIN_PUBLIC_KEY`, `CONFESSION_HMAC_SECRET`).

Start with PM2 and enable auto-boot on reboot:
```bash
pm2 start src/index.js --name campuscircle-api
pm2 save
pm2 startup
```

## 4. Configure HTTPS Reverse Proxy (`/etc/caddy/Caddyfile`)
Replace `api.yourdomain.com` with your API domain (or `<VM_PUBLIC_IP>.sslip.io` for instant free SSL without buying a domain):
```caddy
api.yourdomain.com {
    reverse_proxy localhost:5050
}
```
Reload Caddy:
```bash
sudo systemctl reload caddy
```

## 5. Point Cloudflare Frontend to Oracle API
In **Cloudflare Workers -> campuscircle -> Settings -> Builds -> Variables**, update `VITE_API_URL` to `https://api.yourdomain.com` (and add it to `ALLOWED_ORIGINS` / `CLIENT_URL` on the server if using a custom domain), then trigger a deploy.
