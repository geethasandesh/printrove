require('dotenv').config();
const mongoose = require('mongoose');

async function checkProducts() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');

    const Product = mongoose.model('Product', new mongoose.Schema({}, {strict: false}));
    
    const productsWithLeadTimes = await Product.find({
      avgLeadTimeDays: {$gt: 0}
    }).limit(5).select('title avgLeadTimeDays maxLeadTimeDays productNumber');
    
    console.log('\n=== Products with Lead Times Configured ===');
    console.log(`Found ${productsWithLeadTimes.length} products with lead times\n`);
    
    productsWithLeadTimes.forEach((p, i) => {
      console.log(`${i + 1}. ${p.title || p.productNumber}`);
      console.log(`   Average Lead Time: ${p.avgLeadTimeDays} days`);
      console.log(`   Maximum Lead Time: ${p.maxLeadTimeDays} days\n`);
    });

    if (productsWithLeadTimes.length === 0) {
      console.log('⚠️  NO products have lead times configured yet!');
      console.log('You need to edit a product and set lead times to test ROP features.\n');
    }

    await mongoose.connection.close();
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

checkProducts();

