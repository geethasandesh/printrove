require('dotenv').config();
const mongoose = require('mongoose');

async function addTestSalesData() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB\n');

    // Get a product with lead times
    const Product = mongoose.model('Product', new mongoose.Schema({}, {strict: false}));
    const product = await Product.findOne({}).select('_id title variantConfigurations');
    
    if (!product) {
      console.log('No products found!');
      return;
    }

    console.log(`Using product: ${product.title}`);
    
    // Get first variant - handle both Map and plain object
    let variantKey, variant;
    
    if (product.variantConfigurations) {
      const configs = product.variantConfigurations;
      
      // Check if it's a Map or plain object
      if (configs instanceof Map) {
        const entries = Array.from(configs.entries());
        if (entries.length > 0) {
          [variantKey, variant] = entries[0];
        }
      } else {
        // Plain object
        const keys = Object.keys(configs);
        if (keys.length > 0) {
          variantKey = keys[0];
          variant = configs[keys[0]];
        }
      }
    }
    
    if (!variantKey || !variant) {
      console.log('No variants found!');
      return;
    }

    const sku = variant.inventory?.sku;
    
    if (!sku) {
      console.log('No SKU found!');
      return;
    }

    console.log(`Variant: ${variantKey}`);
    console.log(`SKU: ${sku}\n`);

    // Create SalesHistory collection
    const SalesHistorySchema = new mongoose.Schema({
      productId: String,
      variantKey: String,
      sku: String,
      date: Date,
      quantitySold: Number,
      quantityConsumed: Number,
      source: String,
      orderId: String,
    }, { timestamps: true });

    const SalesHistory = mongoose.models.SalesHistory || 
      mongoose.model('SalesHistory', SalesHistorySchema);

    // Add 30 days of sales data with varying quantities
    const salesData = [];
    const today = new Date();

    for (let i = 0; i < 30; i++) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);

      // Varying daily sales: 15-50 units per day
      // Higher sales on some days to create "maximum daily usage"
      let quantity;
      if (i % 7 === 0 || i % 7 === 6) {
        // Weekends - higher sales
        quantity = Math.floor(Math.random() * 20) + 40; // 40-60 units
      } else {
        // Weekdays - normal sales  
        quantity = Math.floor(Math.random() * 15) + 15; // 15-30 units
      }

      salesData.push({
        productId: product._id.toString(),
        variantKey: variantKey,
        sku: sku,
        date: date,
        quantitySold: quantity,
        quantityConsumed: 0,
        source: 'order',
        orderId: `TEST-${Date.now()}-${i}`,
      });
    }

    await SalesHistory.insertMany(salesData);
    
    const totalSales = salesData.reduce((sum, s) => sum + s.quantitySold, 0);
    console.log('✅ Test sales data added successfully!');
    console.log(`Total sales in 30 days: ${totalSales} units`);
    console.log(`Average daily sales: ${(totalSales / 30).toFixed(2)} units/day\n`);

    console.log('Sample data (last 7 days):');
    salesData.slice(0, 7).forEach((s, i) => {
      console.log(`  Day ${i + 1}: ${s.quantitySold} units`);
    });

    await mongoose.connection.close();
    console.log('\n✅ Done! You can now test ROP calculations.');
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

addTestSalesData();

