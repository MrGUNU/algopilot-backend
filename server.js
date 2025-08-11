// server.js

const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
const bcrypt = require('bcrypt');

// --- Supabase Configuration ---
// IMPORTANT: Replace with your actual Supabase URL and Anon Key
const SUPABASE_URL = 'https://zjrmsxckldgqpykqksgk.supabase.co'; // Step 2 se copy karein
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpqcm1zeGNrbGRncXB5a3Frc2drIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTQ4ODk5NTIsImV4cCI6MjA3MDQ2NTk1Mn0.IyyRmuBUVbY1Iu6E4rSfceioKorKy04hO4yqDNqx5kg'; // Step 2 se copy karein

// Initialize Supabase client
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const app = express();
const PORT = 3001;

// Middleware
app.use(cors()); 
app.use(express.json()); 

// --- API Routes ---

app.get('/', (req, res) => {
    res.send('AlgoPilot Technologies Backend with Supabase is running!');
});

/**
 * @route   POST /api/register
 * @desc    Register a new user with a hashed password
 * @access  Public
 */
app.post('/api/register', async (req, res) => {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
        return res.status(400).json({ message: 'Please enter all fields' });
    }

    try {
        // Check if user already exists
        let { data: existingUser } = await supabase
            .from('users')
            .select('email')
            .eq('email', email)
            .single();

        if (existingUser) {
            return res.status(400).json({ message: 'User with this email already exists' });
        }

        // Hash the password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Save new user with hashed password
        const { data: newUser, error: insertError } = await supabase
            .from('users')
            .insert([{ name, email, password: hashedPassword }])
            .select()
            .single();
        
        if (insertError) throw insertError;

        console.log('User registered:', newUser);
        res.status(201).json({
            message: 'User registered successfully!',
            user: { id: newUser.id, name: newUser.name, email: newUser.email },
        });

    } catch (error) {
        console.error("Error during registration:", error);
        res.status(500).json({ message: error.message || "Something went wrong on the server." });
    }
});

/**
 * @route   POST /api/login
 * @desc    Authenticate a user by comparing hashed password
 * @access  Public
 */
app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ message: 'Please enter all fields' });
    }

    try {
        // Find user by email
        let { data: user, error } = await supabase
            .from('users')
            .select('*')
            .eq('email', email)
            .single();

        if (error || !user) {
            return res.status(400).json({ message: 'Invalid credentials' });
        }

        // Compare the provided password with the stored hash
        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(400).json({ message: 'Invalid credentials' });
        }

        console.log('User logged in:', user.email);
        
        res.status(200).json({
            message: 'Login successful!',
            user: { id: user.id, name: user.name, email: user.email },
        });

    } catch (error) {
        console.error("Error during login:", error);
        res.status(500).json({ message: error.message || "Something went wrong on the server." });
    }
});

/**
 * @route   POST /api/checkout
 * @desc    Save order details to Supabase
 * @access  Public (should be Private in a real app)
 */
app.post('/api/checkout', async (req, res) => {
    const { product, price, billingInfo, accountCredentials } = req.body;

    if (!product || !price || !billingInfo || !accountCredentials) {
        return res.status(400).json({ message: 'Missing required checkout information.' });
    }

    try {
        const { data: newOrder, error } = await supabase
            .from('orders')
            .insert([{ product, price, billingInfo, accountCredentials }])
            .select()
            .single();

        if (error) throw error;

        console.log('Order created with ID:', newOrder.id);
        
        res.status(200).json({
            message: `Successfully processed payment for ${product}.`,
            orderId: newOrder.id
        });

    } catch (error) {
        console.error("Error during checkout:", error);
        res.status(500).json({ message: error.message || "Something went wrong on the server." });
    }
});

// --- Start the server ---
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
