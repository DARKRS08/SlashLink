const mongoose = require("mongoose");

async function connectDatabase(uri) {
  if (!uri) {
    throw new Error("MONGODB_URI is required. Copy backend/.env.example to backend/.env and configure it.");
  }

  mongoose.set("strictQuery", true);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000
  });

  console.log("Connected to MongoDB.");
}

module.exports = connectDatabase;
