FROM node:24-bookworm-slim
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev --no-audit && npm cache clean --force
COPY backend/server.js backend/checkout.js ./
COPY backend/models/ models/
COPY backend/middleware/ middleware/
COPY backend/uploads/ uploads/
WORKDIR /app
COPY *.html ./
COPY css/ css/
COPY js/ js/
COPY images/ images/
WORKDIR /app/backend
ENV NODE_ENV=production
USER node
EXPOSE 5000
CMD ["node", "server.js"]
