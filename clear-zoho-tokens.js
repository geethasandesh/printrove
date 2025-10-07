// Quick script to clear Zoho tokens from database
const mongoose = require('mongoose');
require('dotenv').config();

async function clearTokens() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');

    const result = await mongoose.connection.db.collection('zohotokens').deleteMany({});
    console.log(`Deleted ${result.deletedCount} Zoho tokens`);

    await mongoose.connection.close();
    console.log('Done! Tokens cleared.');
  } catch (error) {
    console.error('Error:', error);
  }
}

clearTokens();

