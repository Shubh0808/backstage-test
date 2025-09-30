# Use Node.js base image
FROM node:18-alpine

# Set working directory
WORKDIR /app

# Copy package files and install
COPY package*.json ./
RUN npm install

# Copy app source code
COPY . .

# Expose default port
EXPOSE 3000

# Start the app
CMD ["npm", "start"]
