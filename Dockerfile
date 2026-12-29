# 게임 서버 이미지 (Fly.io / Railway 등). 빌드 컨텍스트는 저장소 루트.
FROM node:22-slim
WORKDIR /app
COPY shared ./shared
COPY server/package*.json ./server/
RUN cd server && npm ci --omit=dev
COPY server ./server
WORKDIR /app/server
ENV PORT=2567
EXPOSE 2567
CMD ["node", "index.js"]
