const stripe = require('stripe');
const paypal = require('@paypal/checkout-server-sdk');
const { paymentConfig } = require('./config');

// Initialize Stripe
const stripeClient = stripe(paymentConfig.stripe.secretKey);

// Initialize PayPal
function getPayPalClient() {
  try {
    const clientId = paymentConfig.paypal.clientId;
    const clientSecret = paymentConfig.paypal.clientSecret;
    
    // More detailed logging for debugging
    console.log('PayPal client initialization:');
    console.log(`- Client ID: ${clientId.substring(0, 10)}...${clientId.substring(clientId.length - 4)}`);
    console.log(`- Client Secret length: ${clientSecret.length} characters`);
    console.log(`- Environment: ${paymentConfig.paypal.environment}`);
    
    let environment;
    if (paymentConfig.paypal.environment === 'live') {
      environment = new paypal.core.LiveEnvironment(clientId, clientSecret);
    } else {
      environment = new paypal.core.SandboxEnvironment(clientId, clientSecret);
    }
    
    return new paypal.core.PayPalHttpClient(environment);
  } catch (error) {
    console.error("Error initializing PayPal client:", error);
    throw new Error("Failed to initialize PayPal client: " + error.message);
  }
}

// Create a Stripe payment intent
async function createStripePaymentIntent(amount, reservationId, metadata = {}) {
  try {
    const paymentIntent = await stripeClient.paymentIntents.create({
      amount: Math.round(amount * 100), // Convert to cents
      currency: 'ron',
      metadata: {
        reservationId,
        ...metadata
      }
    });
    
    return {
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id
    };
  } catch (error) {
    console.error("Stripe payment intent creation error:", error);
    throw error;
  }
}

// Create a PayPal order
async function createPayPalOrder(amount, reservationId, metadata = {}, returnUrl = '') {
  try {
    console.log(`Creating PayPal order: amount=${amount}, reservationId=${reservationId}, returnUrl=${returnUrl}`);
    
    // Validate inputs
    if (!amount || isNaN(parseFloat(amount))) {
      throw new Error("Invalid amount provided");
    }
    if (!reservationId) {
      throw new Error("Missing reservation ID");
    }
    
    // Get PayPal client (will throw an error if there's an issue with credentials)
    const client = getPayPalClient();
    
    const request = new paypal.orders.OrdersCreateRequest();
    request.prefer("return=representation");
    
    // Ensure amount is properly formatted and convert from RON to EUR (approximate)
    // This is a very simple conversion - in production, you would use a real exchange rate API
    const ronAmount = parseFloat(amount);
    const eurAmount = (ronAmount / 5.0).toFixed(2); // Approximate conversion rate (1 EUR ≈ 5 RON)
    
    console.log(`Converting ${ronAmount} RON to ${eurAmount} EUR for PayPal payment`);
    
    // Build the order body with EUR currency
    const orderBody = {
      intent: 'CAPTURE',
      purchase_units: [{
        amount: {
          currency_code: 'EUR', // Change from RON to EUR
          value: eurAmount
        },
        reference_id: reservationId.toString(),
        description: `Rezervare teren #${reservationId}`,
        custom_id: JSON.stringify(metadata)
      }]
    };
    
    // Add application context with return URL if provided
    if (returnUrl) {
      orderBody.application_context = {
        return_url: returnUrl,
        cancel_url: returnUrl + '?canceled=true',
        brand_name: 'ClubSportiv',
        locale: 'ro-RO',
        user_action: 'PAY_NOW',
        shipping_preference: 'NO_SHIPPING',
        landing_page: 'LOGIN', // Forțează pagina de conectare PayPal
        payment_method: {
          payee_preferred: 'IMMEDIATE_PAYMENT_REQUIRED',
          experience_context: {
            payment_method_preference: 'PAYPAL',
            brand_name: 'ClubSportiv',
            locale: 'ro-RO',
            landing_page: 'LOGIN', // Forțează pagina de conectare PayPal
            user_action: 'PAY_NOW',
            shipping_preference: 'NO_SHIPPING'
          }
        }
      };
    }
    
    console.log('PayPal order request body:', JSON.stringify(orderBody, null, 2));
    
    request.requestBody(orderBody);
    
    // Make the API call to PayPal to create the order
    console.log('Sending request to PayPal...');
    const response = await client.execute(request);
    
    console.log('PayPal order created:', response.result.id);
    
    const approveLink = response.result.links.find(link => link.rel === 'approve');
    if (!approveLink || !approveLink.href) {
      throw new Error('No approval URL found in PayPal response');
    }
    
    return {
      orderId: response.result.id,
      approveUrl: approveLink.href
    };
  } catch (error) {
    // Enhanced error logging
    console.error("PayPal order creation error:", error);
    console.error("Error details:", JSON.stringify(error, null, 2));
    
    if (error.statusCode === 401) {
      throw new Error("PayPal authentication failed. Please check your client ID and secret.");
    }
    
    throw error;
  }
}

// Capture PayPal payment
async function capturePayPalPayment(orderId) {
  try {
    const request = new paypal.orders.OrdersCaptureRequest(orderId);
    request.requestBody({});
    
    const client = getPayPalClient();
    const response = await client.execute(request);
    
    return {
      success: response.result.status === 'COMPLETED',
      transactionId: response.result.purchase_units[0].payments.captures[0].id,
      details: response.result
    };
  } catch (error) {
    console.error("PayPal capture error:", error);
    throw error;
  }
}

// Verify Stripe payment
async function verifyStripePayment(paymentIntentId) {
  try {
    const paymentIntent = await stripeClient.paymentIntents.retrieve(paymentIntentId);
    return {
      success: paymentIntent.status === 'succeeded',
      details: paymentIntent
    };
  } catch (error) {
    console.error("Stripe verification error:", error);
    throw error;
  }
}

module.exports = {
  createStripePaymentIntent,
  createPayPalOrder,
  capturePayPalPayment,
  verifyStripePayment,
  stripePublicKey: paymentConfig.stripe.publicKey,
  paypalClientId: paymentConfig.paypal.clientId
};
