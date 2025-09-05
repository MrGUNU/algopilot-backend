// IMPORTANT: Yeh line sabse upar honi chahiye taaki .env file kaam kare
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const bcrypt = require('bcrypt');
const { Resend } = require('resend');
const Razorpay = require('razorpay');
const crypto = require('crypto');

// --- Configurations ---
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const FROM_EMAIL = process.env.FROM_EMAIL;
const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID;
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

// Initialize clients
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const resend = new Resend(RESEND_API_KEY);
const razorpay = new Razorpay({
    key_id: RAZORPAY_KEY_ID,
    key_secret: RAZORPAY_KEY_SECRET,
});

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// --- API Routes ---

app.get('/api', (req, res) => {
    res.send('TRADELOOM INOVATIONS Backend is running!');
});

// Register Route
app.post('/api/register', async (req, res) => {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ message: 'Please enter all fields' });

    try {
        let { data: existingUser } = await supabase.from('users').select('email').eq('email', email).single();
        if (existingUser) return res.status(400).json({ message: 'User with this email already exists' });

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const { data: newUser, error } = await supabase.from('users').insert([{ name, email, password: hashedPassword }]).select().single();
        if (error) throw error;
        
        res.status(201).json({ message: 'User registered successfully!', user: { id: newUser.id, name: newUser.name, email: newUser.email } });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Login Route
app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ message: 'Please enter all fields' });

    try {
        let { data: user, error } = await supabase.from('users').select('*').eq('email', email).single();
        if (error || !user) return res.status(400).json({ message: 'Invalid credentials' });

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(400).json({ message: 'Invalid credentials' });

        res.status(200).json({ message: 'Login successful!', user: { id: user.id, name: user.name, email: user.email } });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Demo Request Route
app.post('/api/request-demo', async (req, res) => {
    const { name, email, message } = req.body;
    if (!name || !email) return res.status(400).json({ message: 'Name and Email are required.' });

    const demoId = Math.floor(100000 + Math.random() * 900000); // 6-digit random ID
    const demoPass = crypto.randomBytes(4).toString('hex'); // 8-char random password

    try {
        // Email to User with Demo Credentials
        await resend.emails.send({
            from: `TRADELOOM INOVATIONS <${FROM_EMAIL}>`,
            to: email,
            subject: 'Your Demo Account Details!',
            html: `<h3>Hi ${name},</h3>
                   <p>Thank you for your interest. Here are your demo account credentials:</p>
                   <p><strong>Login ID:</strong> ${demoId}</p>
                   <p><strong>Password:</strong> ${demoPass}</p>
                   <p>Our team will also get in touch with you shortly with further instructions.</p>
                   <br><p>Best Regards,</p><p>The TRADELOOM Team</p>`
        });
        res.status(200).json({ message: 'Demo request sent successfully!' });
    } catch (error) {
        res.status(500).json({ message: 'Failed to send demo request email.' });
    }
});

// --- RAZORPAY PAYMENT FLOW ---

// 1. Create Order
app.post('/api/create-order', async (req, res) => {
    const { amount, currency } = req.body;
    const options = {
        amount: amount * 100, // Amount in paisa
        currency: currency || 'INR',
        receipt: `receipt_order_${new Date().getTime()}`
    };
    try {
        const order = await razorpay.orders.create(options);
        res.json({
            id: order.id,
            currency: order.currency,
            amount: order.amount,
            keyId: RAZORPAY_KEY_ID
        });
    } catch (error) {
        res.status(500).send(error);
    }
});

// 2. Verify Payment and Save Order
app.post('/api/verify-payment', async (req, res) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderDetails } = req.body;
    
    const body = razorpay_order_id + "|" + razorpay_payment_id;
    const expectedSignature = crypto.createHmac('sha256', RAZORPAY_KEY_SECRET).update(body.toString()).digest('hex');

    if (expectedSignature === razorpay_signature) {
        // Payment is authentic, save the order to Supabase
        try {
            const { data: newOrder, error } = await supabase
                .from('orders')
                .insert([orderDetails])
                .select()
                .single();
            if (error) throw error;
            
            // Send confirmation email
            await resend.emails.send({
                from: `TRADELOOM INOVATIONS <${FROM_EMAIL}>`,
                to: orderDetails.billingInfo.email,
                subject: 'Your Order is Confirmed!',
                html: `<h3>Hi ${orderDetails.billingInfo.firstName},</h3>
                       <p>Thank you for your purchase of ${orderDetails.product}. Your order is confirmed.</p>
                       <p>We will set up your trading bot on the provided account credentials within 24 hours.</p>
                       <br><p>Best Regards,</p><p>The TRADELOOM Team</p>`
            });

            res.status(200).json({ success: true, message: "Payment verified successfully", orderId: newOrder.id });

        } catch (dbError) {
            res.status(500).json({ success: false, message: "Database error: " + dbError.message });
        }
    } else {
        res.status(400).json({ success: false, message: "Payment verification failed" });
    }
});


// Export the app for Vercel
module.exports = app;
