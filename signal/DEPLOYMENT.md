# Signaling Server Deployment Guide

## Prerequisites
- Ubuntu VPS with sudo access
- Go installed on VPS (if building on server)
- Compiled `signaling-server` binary

## Quick Deployment

### Option 1: Using the automated script

1. **Build the server** (on your local machine or VPS):
   ```bash
   cd signal
   make build
   ```

2. **Upload files to VPS**:
   ```bash
   # Upload using scp
   scp signaling-server .env signaling-server.service deploy.sh user@your-vps-ip:/tmp/
   ```

3. **Run deployment script on VPS**:
   ```bash
   ssh user@your-vps-ip
   cd /tmp
   chmod +x deploy.sh
   sudo bash deploy.sh
   ```

### Option 2: Manual setup

1. **Build and upload**:
   ```bash
   # On local machine
   cd signal
   make build
   scp signaling-server .env user@your-vps-ip:/tmp/
   ```

2. **On VPS - Create installation directory**:
   ```bash
   sudo mkdir -p /backend/signal
   sudo mv /tmp/signaling-server /backend/signal/
   sudo mv /tmp/.env /backend/signal/
   sudo chmod +x /backend/signal/signaling-server
   ```

3. **Create systemd service file**:
   ```bash
   sudo nano /etc/systemd/system/signaling-server.service
   ```
   
   Copy and paste this content into the file:
   ```ini
   [Unit]
   Description=WebRTC Signaling Server
   After=network.target

   [Service]
   Type=simple
   User=root
   Group=root
   WorkingDirectory=/backend/signal
   ExecStart=/backend/signal/signaling-server
   Restart=always
   RestartSec=5
   StandardOutput=journal
   StandardError=journal

   # Security hardening
   NoNewPrivileges=true
   PrivateTmp=true

   [Install]
   WantedBy=multi-user.target
   ```
   
   Save and exit (Ctrl+X, then Y, then Enter in nano).

4. **Configure firewall**:
   ```bash
   sudo ufw allow 3479/tcp
   sudo ufw status
   ```

5. **Start the service**:
   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable signaling-server
   sudo systemctl start signaling-server
   ```

6. **Check status**:
   ```bash
   sudo systemctl status signaling-server
   ```

## Already Have Binary at /backend/signal?

If your binary is already at `/backend/signal/signaling-server`:

1. **Create the service file**:
   ```bash
   sudo nano /etc/systemd/system/signaling-server.service
   ```
   
   Paste this content:
   ```ini
   [Unit]
   Description=WebRTC Signaling Server
   After=network.target

   [Service]
   Type=simple
   User=root
   Group=root
   WorkingDirectory=/backend/signal
   ExecStart=/backend/signal/signaling-server
   Restart=always
   RestartSec=5
   StandardOutput=journal
   StandardError=journal

   NoNewPrivileges=true
   PrivateTmp=true

   [Install]
   WantedBy=multi-user.target
   ```
   
   Save (Ctrl+X, Y, Enter)

2. **Ensure .env file exists**:
   ```bash
   ls -la /backend/signal/.env
   # If not exists, create it:
   sudo nano /backend/signal/.env
   ```
   
   Add:
   ```
   SERVER_ADDR=:3479
   POOL_SIZE=100
   MAX_MESSAGE_SIZE=65536
   PING_INTERVAL=30
   PONG_TIMEOUT=60
   ```

3. **Make binary executable**:
   ```bash
   sudo chmod +x /backend/signal/signaling-server
   ```

4. **Allow port in firewall**:
   ```bash
   sudo ufw allow 3479/tcp
   sudo ufw status
   ```

5. **Start service**:
   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable signaling-server
   sudo systemctl start signaling-server
   sudo systemctl status signaling-server
   ```

## Firewall Configuration

### UFW (Ubuntu Firewall)
```bash
# Allow signaling server port
sudo ufw allow 3479/tcp comment 'WebRTC Signaling Server'

# Check firewall status
sudo ufw status numbered

# Enable firewall if not already enabled
sudo ufw enable
```

### iptables (alternative)
```bash
sudo iptables -A INPUT -p tcp --dport 3479 -j ACCEPT
sudo iptables-save | sudo tee /etc/iptables/rules.v4
```

### Cloud Provider Firewall
If using AWS, GCP, Azure, etc., also configure security groups:
- **AWS**: Add inbound rule for TCP port 3479
- **GCP**: Add firewall rule for TCP port 3479
- **Azure**: Add inbound security rule for TCP port 3479

## Service Management Commands

```bash
# Start service
sudo systemctl start signaling-server

# Stop service
sudo systemctl stop signaling-server

# Restart service
sudo systemctl restart signaling-server

# Check status
sudo systemctl status signaling-server

# View logs (live)
sudo journalctl -u signaling-server -f

# View last 100 lines of logs
sudo journalctl -u signaling-server -n 100

# Enable on boot
sudo systemctl enable signaling-server

# Disable on boot
sudo systemctl disable signaling-server
```

## Verification

1. **Check if service is running**:
   ```bash
   sudo systemctl status signaling-server
   ```

2. **Check if port is listening**:
   ```bash
   sudo netstat -tlnp | grep 3479
   # or
   sudo ss -tlnp | grep 3479
   ```

3. **Test WebSocket connection**:
   ```bash
   # Install wscat if not available
   npm install -g wscat
   
   # Test connection
   wscat -c ws://your-vps-ip:3479/ws
   ```

4. **Check logs for errors**:
   ```bash
   sudo journalctl -u signaling-server --since "5 minutes ago"
   ```

## Updating the Server

```bash
# 1. Build new version locally
cd signal
make build

# 2. Upload to VPS
scp signaling-server user@your-vps-ip:/tmp/

# 3. On VPS, stop service and update
sudo systemctl stop signaling-server
sudo mv /tmp/signaling-server /backend/signal/
sudo chmod +x /backend/signal/signaling-server
sudo systemctl start signaling-server

# 4. Verify
sudo systemctl status signaling-server
```

## Troubleshooting

### Service won't start
```bash
# Check for errors in logs
sudo journalctl -u signaling-server -n 50

# Check binary permissions
ls -la /backend/signal/signaling-server

# Test binary manually
cd /backend/signal
sudo ./signaling-server
```

### Port already in use
```bash
# Find what's using the port
sudo lsof -i :3479
sudo netstat -tlnp | grep 3479

# Kill the process if needed
sudo kill -9 <PID>
```

### Permission denied
```bash
# Fix ownership and permissions
sudo chmod +x /backend/signal/signaling-server
sudo chown root:root /backend/signal/signaling-server
```

### Firewall blocking connections
```bash
# Check if firewall is active
sudo ufw status

# Allow the port
sudo ufw allow 3479/tcp

# Check if port is open from outside
telnet your-vps-ip 3479
```

## Security Recommendations

1. **Use reverse proxy** (nginx/caddy) with SSL:
   ```nginx
   server {
       listen 443 ssl http2;
       server_name signal.yourdomain.com;
       
       ssl_certificate /path/to/cert.pem;
       ssl_certificate_key /path/to/key.pem;
       
       location /ws {
           proxy_pass http://localhost:3479;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection "upgrade";
           proxy_set_header Host $host;
       }
   }
   ```

2. **Limit connections** using firewall:
   ```bash
   sudo ufw limit 3479/tcp
   ```

3. **Monitor logs regularly**:
   ```bash
   sudo journalctl -u signaling-server --since today
   ```

4. **Set up log rotation** if not using systemd journal

## Performance Tuning

Edit `/backend/signal/.env`:
```bash
SERVER_ADDR=:3479
POOL_SIZE=100
MAX_MESSAGE_SIZE=65536
PING_INTERVAL=30
PONG_TIMEOUT=60
```

After changes:
```bash
sudo systemctl restart signaling-server
```
