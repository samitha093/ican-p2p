.PHONY: build run test clean help

# Build the binary
build:
	@echo "🔨 Building signaling server..."
	go build -o signaling-server .

# Build optimized (smaller binary)
build-optimized:
	@echo "🔨 Building optimized signaling server..."
	go build -ldflags="-s -w" -o signaling-server .

# Build for Linux (VPS deployment)
build-linux:
	@echo "🐧 Building for Linux..."
	GOOS=linux GOARCH=amd64 go build -o signaling-server .

# Build for all platforms
build-all:
	@echo "🌍 Building for all platforms..."
	GOOS=linux GOARCH=amd64 go build -o signaling-server-linux .
	GOOS=darwin GOARCH=amd64 go build -o signaling-server-mac .
	GOOS=windows GOARCH=amd64 go build -o signaling-server-windows.exe .

# Run the server locally
run:
	@echo "🚀 Starting signaling server..."
	go run main.go

# Run with custom settings
run-custom:
	@echo "🚀 Starting signaling server with custom settings..."
	go run main.go -addr :8080 -pool 200

# Run tests
test:
	@echo "🧪 Running tests..."
	go test ./... -v

# Clean build artifacts
clean:
	@echo "🧹 Cleaning..."
	rm -f signaling-server signaling-server-*
	go clean

# Check server stats
stats:
	@echo "📊 Server Statistics:"
	@curl -s http://localhost:8080/stats | jq . 2>/dev/null || curl -s http://localhost:8080/stats

# Check server health
health:
	@echo "💚 Server Health:"
	@curl -s http://localhost:8080/health | jq . 2>/dev/null || curl -s http://localhost:8080/health

# Format code
fmt:
	@echo "🎨 Formatting code..."
	go fmt ./...

# Download dependencies
deps:
	@echo "📦 Downloading dependencies..."
	go mod download

# Update dependencies
update-deps:
	@echo "⬆️  Updating dependencies..."
	go get -u ./...
	go mod tidy

# Show help
help:
	@echo "📚 Available commands:"
	@echo "  make build           - Build the binary"
	@echo "  make build-optimized - Build optimized (smaller) binary"
	@echo "  make build-linux     - Build for Linux VPS"
	@echo "  make build-all       - Build for all platforms"
	@echo "  make run             - Run the server locally"
	@echo "  make run-custom      - Run with custom settings"
	@echo "  make test            - Run tests"
	@echo "  make clean           - Clean build artifacts"
	@echo "  make stats           - Check server statistics"
	@echo "  make health          - Check server health"
	@echo "  make fmt             - Format code"
	@echo "  make deps            - Download dependencies"
	@echo "  make update-deps     - Update dependencies"

