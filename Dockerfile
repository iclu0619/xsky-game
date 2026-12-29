FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js ./
COPY public ./public
RUN gzip -9k public/play/index.wasm public/play/index.pck public/play/index.js
USER node
ENV PORT=8080
EXPOSE 8080
CMD ["node", "server.js"]
