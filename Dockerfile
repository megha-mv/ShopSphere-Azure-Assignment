# Optional container image for the Node.js API. Docker is not needed for local development.
FROM node:20-alpine
WORKDIR /app
COPY backend/package*.json ./
RUN npm install --omit=dev
COPY backend/src ./src
EXPOSE 4000
CMD ["npm", "start"]
