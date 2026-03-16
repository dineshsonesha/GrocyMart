# Use Node.js image for building the frontend
FROM node:20-alpine AS build

# Set working directory inside the container
WORKDIR /app

# Copy package.json and install dependencies
COPY package*.json .
RUN npm install

# Copy all frontend source files
COPY . .

# Build the Vite project (creates dist folder)
RUN npm run build 

# Expose default port
EXPOSE 8080

# Start
CMD ["npm","run","dev"]