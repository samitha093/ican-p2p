package main

import (
	"flag"
	"log"
	"os"
	"os/signal"
	"strconv"
	"syscall"

	"ican-p2p-signaling/server"

	"github.com/joho/godotenv"
)

func main() {
	// Load .env file
	if err := godotenv.Load(); err != nil {
		log.Println("⚠️  No .env file found, using defaults")
	}

	// Get defaults from environment variables
	defaultAddr := getEnv("SERVER_ADDR", ":8080")
	defaultPoolSize := getEnvAsInt("POOL_SIZE", 100)

	// Command line flags (override env vars)
	addr := flag.String("addr", defaultAddr, "HTTP service address")
	poolSize := flag.Int("pool", defaultPoolSize, "Worker pool size (number of goroutines)")
	flag.Parse()

	// Create and start server
	srv := server.NewServer(*poolSize)

	// Handle graceful shutdown
	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, os.Interrupt, syscall.SIGTERM)

	go func() {
		<-sigChan
		log.Println("\n🛑 Interrupt signal received")
		srv.Shutdown()
		os.Exit(0)
	}()

	// Run server
	log.Printf("Starting server with pool size: %d", *poolSize)
	if err := srv.Run(*addr); err != nil {
		log.Fatalf("❌ Server failed: %v", err)
	}
}

// getEnv gets an environment variable or returns a default value
func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

// getEnvAsInt gets an environment variable as an integer or returns a default value
func getEnvAsInt(key string, defaultValue int) int {
	if valueStr := os.Getenv(key); valueStr != "" {
		if value, err := strconv.Atoi(valueStr); err == nil {
			return value
		}
	}
	return defaultValue
}
