#!/bin/bash

# Exit immediately on any error
set -e

echo "Running npm build..."
npm run build

echo "Building Docker image..."
docker build -t vicky5694/printrove --platform linux/amd64 .

echo "Pushing Docker image to Docker Hub..."
docker push vicky5694/printrove

echo "Connecting to remote server and redeploying..."

ssh root@103.191.208.233 << 'EOF'
set -e
echo "Navigating to /printrove directory..."
cd /printrove

echo "Stopping and removing existing containers..."
docker-compose down

echo "Removing old Docker image..."
docker rmi vicky5694/printrove:latest || true

echo "Starting services with new image..."
docker-compose up -d

echo "Deployment complete."
EOF