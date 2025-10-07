npm run build
docker buildx build --platform linux/amd64 -t vicky5694/printrove
docker push vicky5694/printrove
ssh root@103.191.208.233 