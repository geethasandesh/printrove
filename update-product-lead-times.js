require('dotenv').config();
const mongoose = require('mongoose');

async function updateLeadTimes() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB\n');

    const Product = mongoose.model('Product', new mongoose.Schema({}, {strict: false}));
    
    // Update White Tshirt with lead times
    const result = await Product.findByIdAndUpdate(
      '689ed60a34d915dba8918039',
      {
        $set: {
          avgLeadTimeDays: 25,
          maxLeadTimeDays: 30,
        }
      },
      { new: true }
    );

    if (result) {
      console.log('✅ Product updated successfully!');
      console.log('\nProduct:', result.title);
      console.log('Average Lead Time:', result.avgLeadTimeDays, 'days');
      console.log('Maximum Lead Time:', result.maxLeadTimeDays, 'days');
      console.log('\n✅ Lead times configured! Ready for ROP testing.');
    } else {
      console.log('❌ Product not found');
    }

    await mongoose.connection.close();
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

updateLeadTimes();

