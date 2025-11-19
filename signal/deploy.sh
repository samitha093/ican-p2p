#!/bin/bash

# Signaling Server Deployment Script for Ubuntu VPS
# Run this script with sudo: sudo bash deploy.sh

set -e

echo "🚀 Starting signaling server deployment..."

# Configuration
SERVICE_NAME="signaling-server"
INSTALL_DIR="/backend/signal"
USER="root"
GROUP="root"

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
    echo "❌ Please run as root: sudo bash deploy.sh"
    exit 1
fi

echo "📦 Creating installation directory..."
mkdir -p $INSTALL_DIR

echo "📝 Copying files..."
cp signaling-server $INSTALL_DIR/
cp .env $INSTALL_DIR/
chmod +x $INSTALL_DIR/signaling-server

echo "👤 Setting ownership..."
chown -R $USER:$GROUP $INSTALL_DIR

echo "📋 Installing systemd service..."
cp signaling-server.service /etc/systemd/system/
chmod 644 /etc/systemd/system/signaling-server.service

echo "🔄 Reloading systemd daemon..."
systemctl daemon-reload

echo "🔥 Configuring firewall (UFW)..."
if command -v ufw &> /dev/null; then
    ufw allow 3479/tcp comment 'WebRTC Signaling Server'
    ufw status
else
    echo "⚠️  UFW not found. Please configure firewall manually:"
    echo "    sudo ufw allow 3479/tcp"
fi

echo "✅ Enabling service to start on boot..."
systemctl enable $SERVICE_NAME

echo "🚀 Starting service..."
systemctl start $SERVICE_NAME

echo ""
echo "✨ Deployment complete!"
echo ""
echo "📊 Service Status:"
systemctl status $SERVICE_NAME --no-pager

echo ""
echo "📝 Useful commands:"
echo "  Check status:  sudo systemctl status $SERVICE_NAME"
echo "  Stop service:  sudo systemctl stop $SERVICE_NAME"
echo "  Start service: sudo systemctl start $SERVICE_NAME"
echo "  Restart:       sudo systemctl restart $SERVICE_NAME"
echo "  View logs:     sudo journalctl -u $SERVICE_NAME -f"
echo "  Disable:       sudo systemctl disable $SERVICE_NAME"
