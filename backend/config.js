const path = require('path');

// Database configuration
const dbConfig = {
  // Use an absolute path to the database file
  path: path.resolve(__dirname, 'database.db'),
};

// Payment configuration
const paymentConfig = {
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY || 'sk_test_your_stripe_test_key',
    publicKey: process.env.STRIPE_PUBLIC_KEY || 'pk_test_your_stripe_test_key',
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || 'whsec_your_webhook_secret'
  },
  paypal: {
    // Updated PayPal credentials with complete Client ID
    clientId: process.env.PAYPAL_CLIENT_ID || 'AeyaNw1-71Vx8afAn_2cixzkHQ8KrWIq-b_E9gBghu2vV8FKEsM9hWYm3HoifYH-gqGanMsvq9RgTHSE',
    clientSecret: process.env.PAYPAL_CLIENT_SECRET || 'EPPhKZcZACjd1sMzaoY1kfNNaObFecQRL4kEEHYIvzdj9qzzvPq1rC0YEENBk9s6WHxSkrU87ri0iWwy',
    environment: process.env.PAYPAL_ENVIRONMENT || 'sandbox' // sandbox or live
  }
};

// Export configuration
module.exports = {
  dbConfig,
  paymentConfig,
};
