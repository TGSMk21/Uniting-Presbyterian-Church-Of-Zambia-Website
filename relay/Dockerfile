FROM bluenviron/mediamtx:1-ffmpeg AS mtx

FROM node:22-alpine
RUN apk add --no-cache ffmpeg curl ca-certificates openssl
COPY --from=mtx /mediamtx /usr/local/bin/mediamtx

WORKDIR /app
COPY server.mjs mediamtx.yml entrypoint.sh /app/
RUN chmod +x /app/entrypoint.sh

EXPOSE 8080 1935
ENTRYPOINT ["/app/entrypoint.sh"]
